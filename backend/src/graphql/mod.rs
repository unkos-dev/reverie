//! Authenticated GraphQL execution with build-generated document admission.

use std::collections::BTreeMap;
use std::sync::Arc;

use async_graphql::parser::types::{DocumentOperations, OperationType};
use async_graphql::{Context, EmptySubscription, ErrorExtensions, Object, Schema};
use async_graphql_axum::GraphQLResponse;
use axum::extract::{Extension, State};
use axum::http::HeaderMap;
use tower_sessions::Session;
use utoipa_axum::{router::OpenApiRouter, routes};

use crate::auth::{middleware::CurrentUser, scope::Scope};
use crate::error::AppError;
use crate::extract::ApiJson;
use crate::models::{role::Role, theme_preference::ThemePreference as StoredThemePreference};
use crate::security::csrf::{CSRF_SESSION_KEY, verify_session_csrf};
use crate::state::AppState;
use id::Kind as _;

macro_rules! enum_items {
    ($name:ident { $($variant:ident => $wire:literal),+ }) => {
        #[derive(Clone, Copy, PartialEq, Eq)]
        pub(super) enum $name { $($variant),+ }
        impl async_graphql::resolver_utils::EnumType for $name {
            fn items() -> &'static [async_graphql::resolver_utils::EnumItem<Self>] {
                &[$(async_graphql::resolver_utils::EnumItem { name: $wire, value: Self::$variant }),+]
            }
        }
    };
}
macro_rules! enum_meta {
    ($name:ident { $($wire:literal),+ }) => {
        async_graphql::registry::MetaType::Enum {
            name: stringify!($name).into(), description: None,
            enum_values: [$(($wire.into(), async_graphql::registry::MetaEnumValue {
                name: $wire.into(), description: None,
                deprecation: async_graphql::registry::Deprecation::NoDeprecated,
                visible: None, inaccessible: false, tags: Vec::new(), directive_invocations: Vec::new(),
            })),+].into_iter().collect(),
            visible: None, inaccessible: false, tags: Vec::new(),
            rust_typename: Some(std::any::type_name::<Self>()),
            directive_invocations: Vec::new(), requires_scopes: Vec::new(),
        }
    };
}
macro_rules! input_impl {
    ($name:ident { $($wire:literal),+ }) => {
        impl async_graphql::InputType for $name {
            type RawValueType = Self;
            fn type_name() -> std::borrow::Cow<'static, str> { stringify!($name).into() }
            fn create_type_info(registry: &mut async_graphql::registry::Registry) -> String {
                registry.create_input_type::<Self, _>(async_graphql::registry::MetaTypeId::Enum, |_| {
                    enum_meta!($name { $($wire),+ })
                })
            }
            fn parse(value: Option<async_graphql::Value>) -> async_graphql::InputValueResult<Self> {
                async_graphql::resolver_utils::parse_enum(value.unwrap_or(async_graphql::Value::Null))
            }
            fn to_value(&self) -> async_graphql::Value { async_graphql::resolver_utils::enum_value(*self) }
            fn as_raw_value(&self) -> Option<&Self> { Some(self) }
        }
    };
}
macro_rules! output_impl {
    ($name:ident { $($wire:literal),+ }) => {
        impl async_graphql::OutputType for $name {
            fn type_name() -> std::borrow::Cow<'static, str> { stringify!($name).into() }
            fn create_type_info(registry: &mut async_graphql::registry::Registry) -> String {
                registry.create_output_type::<Self, _>(async_graphql::registry::MetaTypeId::Enum, |_| {
                    enum_meta!($name { $($wire),+ })
                })
            }
            fn resolve(
                &self,
                _: &async_graphql::ContextSelectionSet<'_>,
                _: &async_graphql::Positioned<async_graphql::parser::types::Field>,
            ) -> impl std::future::Future<Output = async_graphql::ServerResult<async_graphql::Value>> + Send {
                std::future::ready(Ok(async_graphql::resolver_utils::enum_value(*self)))
            }
        }
    };
}
macro_rules! input_enum {
    ($name:ident { $($variant:ident => $wire:literal),+ $(,)? }) => {
        enum_items!($name { $($variant => $wire),+ });
        input_impl!($name { $($wire),+ });
    };
}
macro_rules! output_enum {
    ($name:ident { $($variant:ident => $wire:literal),+ $(,)? }) => {
        enum_items!($name { $($variant => $wire),+ });
        output_impl!($name { $($wire),+ });
    };
}
macro_rules! input_output_enum {
    ($name:ident { $($variant:ident => $wire:literal),+ $(,)? }) => {
        enum_items!($name { $($variant => $wire),+ });
        input_impl!($name { $($wire),+ });
        output_impl!($name { $($wire),+ });
    };
}
mod complexity;
mod id;
mod library;
mod loaders;
mod mutations;
mod versions;

/// Build-profile policy for document admission and schema introspection.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ExecutionPolicy {
    /// Developer documents and introspection are available.
    Development,
    /// Only embedded documents execute, with schema introspection disabled.
    Production,
}

impl ExecutionPolicy {
    const fn for_build() -> Self {
        if cfg!(debug_assertions) {
            Self::Development
        } else {
            Self::Production
        }
    }
}

/// Root queries, with scopes declared on each field.
pub struct Query;

struct ReadScope;
struct WriteScope;
struct BrowserSession;
impl async_graphql::Guard for BrowserSession {
    fn check(
        &self,
        ctx: &Context<'_>,
    ) -> impl std::future::Future<Output = async_graphql::Result<()>> {
        std::future::ready(
            ctx.data::<CurrentUser>()
                .and_then(|user| user.require_browser_session().map_err(safe_error)),
        )
    }
}

impl async_graphql::Guard for WriteScope {
    fn check(
        &self,
        ctx: &Context<'_>,
    ) -> impl std::future::Future<Output = async_graphql::Result<()>> {
        std::future::ready(
            ctx.data::<CurrentUser>()
                .and_then(|user| user.require_scope(Scope::Write).map_err(safe_error)),
        )
    }
}

impl async_graphql::Guard for ReadScope {
    fn check(
        &self,
        ctx: &Context<'_>,
    ) -> impl std::future::Future<Output = async_graphql::Result<()>> {
        std::future::ready(
            ctx.data::<CurrentUser>()
                .and_then(|user| user.require_scope(Scope::Read).map_err(safe_error)),
        )
    }
}

#[async_graphql::TypeDirective(location = "Object", rename_args = "snake_case")]
fn fetchable(field_name: String) {}

output_enum!(UserRole { Admin => "ADMIN", Adult => "ADULT", Child => "CHILD" });
impl From<Role> for UserRole {
    fn from(value: Role) -> Self {
        match value {
            Role::Admin => Self::Admin,
            Role::Adult => Self::Adult,
            Role::Child => Self::Child,
        }
    }
}
impl From<UserRole> for Role {
    fn from(value: UserRole) -> Self {
        match value {
            UserRole::Admin => Self::Admin,
            UserRole::Adult => Self::Adult,
            UserRole::Child => Self::Child,
        }
    }
}

input_output_enum!(ThemePreference { System => "SYSTEM", Light => "LIGHT", Dark => "DARK" });
impl From<StoredThemePreference> for ThemePreference {
    fn from(value: StoredThemePreference) -> Self {
        match value {
            StoredThemePreference::System => Self::System,
            StoredThemePreference::Light => Self::Light,
            StoredThemePreference::Dark => Self::Dark,
        }
    }
}
impl From<ThemePreference> for StoredThemePreference {
    fn from(value: ThemePreference) -> Self {
        match value {
            ThemePreference::System => Self::System,
            ThemePreference::Light => Self::Light,
            ThemePreference::Dark => Self::Dark,
        }
    }
}

/// Caller-owned identity, independent of existing browser account projections.
#[derive(async_graphql::SimpleObject)]
#[graphql(complex)]
pub struct Viewer {
    id: async_graphql::ID,
    is_child: bool,
    #[graphql(skip)]
    preferences: Option<crate::services::preferences::PreferencesResponse>,
    #[graphql(skip)]
    saved_theme: Option<ThemePreference>,
    #[graphql(skip)]
    saved_metadata_review: Option<crate::services::preferences::MetadataReviewPreferences>,
}

impl Viewer {
    fn new(
        user: &CurrentUser,
        preferences: Option<crate::services::preferences::PreferencesResponse>,
    ) -> Self {
        Self {
            id: id::User::encode(user.user_id),
            is_child: user.is_child(),
            preferences,
            saved_theme: None,
            saved_metadata_review: None,
        }
    }
}

#[async_graphql::ComplexObject]
impl Viewer {
    async fn display_name(&self, ctx: &Context<'_>) -> async_graphql::Result<String> {
        let loader = ctx.data::<loaders::RequestLoader>()?.loader();
        Ok(loader.account_profile().await?.display_name.clone())
    }

    async fn role(&self, ctx: &Context<'_>) -> async_graphql::Result<UserRole> {
        let loader = ctx.data::<loaders::RequestLoader>()?.loader();
        Ok(loader.account_profile().await?.role.into())
    }

    async fn email(&self, ctx: &Context<'_>) -> async_graphql::Result<Option<String>> {
        let loader = ctx.data::<loaders::RequestLoader>()?.loader();
        Ok(loader.account_profile().await?.email.clone())
    }

    #[graphql(guard = "BrowserSession")]
    async fn email_verified(&self, ctx: &Context<'_>) -> async_graphql::Result<bool> {
        let loader = ctx.data::<loaders::RequestLoader>()?.loader();
        Ok(loader.account_profile().await?.email_verified)
    }

    #[expect(
        clippy::unused_async,
        clippy::unused_async_trait_impl,
        reason = "async-graphql accepts a guarded resolver only as an async fn"
    )]
    #[graphql(guard = "BrowserSession")]
    async fn mail_enabled(&self, ctx: &Context<'_>) -> async_graphql::Result<bool> {
        Ok(ctx.data::<AppState>()?.mail.is_some())
    }

    async fn has_local_password(&self, ctx: &Context<'_>) -> async_graphql::Result<bool> {
        let loader = ctx.data::<loaders::RequestLoader>()?.loader();
        Ok(loader.account_profile().await?.has_local_password)
    }

    async fn theme_preference(&self, ctx: &Context<'_>) -> async_graphql::Result<ThemePreference> {
        if let Some(theme) = self.saved_theme {
            return Ok(theme);
        }
        let loader = ctx.data::<loaders::RequestLoader>()?.loader();
        Ok(loader.account_profile().await?.theme_preference.into())
    }

    async fn csrf_token(&self, ctx: &Context<'_>) -> async_graphql::Result<Option<String>> {
        // THREAT: Only browser sessions can read their session-bound synchronizer token.
        if ctx
            .data::<CurrentUser>()?
            .require_browser_session()
            .is_err()
        {
            return Ok(None);
        }
        ctx.data::<Session>()?
            .get::<String>(CSRF_SESSION_KEY)
            .await
            .map_err(|error| safe_error(AppError::Internal(error.into())))
    }

    #[graphql(guard = "ReadScope")]
    async fn library_preferences(
        &self,
        ctx: &Context<'_>,
    ) -> async_graphql::Result<mutations::LibraryPreferences> {
        if let Some(preferences) = &self.preferences {
            return mutations::LibraryPreferences::new(preferences);
        }
        let preferences = crate::services::preferences::get_preferences(ctx.data()?, ctx.data()?)
            .await
            .map_err(safe_error)?;
        mutations::LibraryPreferences::new(&preferences)
    }

    #[graphql(guard = "ReadScope")]
    async fn metadata_review_preferences(
        &self,
        ctx: &Context<'_>,
    ) -> async_graphql::Result<mutations::MetadataReviewPreferences> {
        if let Some(preferences) = self.saved_metadata_review {
            return Ok(preferences.into());
        }
        let preferences =
            crate::services::preferences::get_metadata_review_preferences(ctx.data()?, ctx.data()?)
                .await
                .map_err(safe_error)?;
        Ok(preferences.into())
    }
}

#[Object]
impl Query {
    #[expect(
        clippy::unused_async,
        clippy::unused_async_trait_impl,
        reason = "async-graphql accepts a guarded resolver only as an async fn"
    )]
    #[graphql(guard = "ReadScope")]
    async fn viewer(&self, ctx: &Context<'_>) -> async_graphql::Result<Viewer> {
        Ok(Viewer::new(ctx.data::<CurrentUser>()?, None))
    }
    #[graphql(guard = "ReadScope")]
    async fn node(
        &self,
        ctx: &Context<'_>,
        id: async_graphql::ID,
    ) -> async_graphql::Result<Option<library::Node>> {
        if let Some(user_id) = id::User::decode(&id) {
            if user_id == ctx.data::<CurrentUser>()?.user_id {
                return self
                    .viewer(ctx)
                    .await
                    .map(|viewer| Some(library::Node::Viewer(viewer)));
            }
            return Ok(None);
        }
        if id::Work::decode(&id).is_some() {
            return library::work(ctx, &id)
                .await
                .map(|value| value.map(library::Node::Work));
        }
        if id::Manifestation::decode(&id).is_some() {
            return library::manifestation(ctx, &id)
                .await
                .map(|value| value.map(library::Node::Manifestation));
        }
        if id::Shelf::decode(&id).is_some() {
            return library::shelf(ctx, &id)
                .await
                .map(|value| value.map(library::Node::Shelf));
        }
        if id::Series::decode(&id).is_some() {
            return library::series(ctx, &id)
                .await
                .map(|value| value.map(library::Node::Series));
        }
        Ok(None)
    }
    #[graphql(guard = "ReadScope")]
    async fn work(
        &self,
        ctx: &Context<'_>,
        id: async_graphql::ID,
    ) -> async_graphql::Result<Option<library::Work>> {
        library::work(ctx, &id).await
    }
    #[graphql(guard = "ReadScope")]
    async fn manifestation(
        &self,
        ctx: &Context<'_>,
        id: async_graphql::ID,
    ) -> async_graphql::Result<Option<library::Manifestation>> {
        library::manifestation(ctx, &id).await
    }
    #[graphql(guard = "ReadScope")]
    async fn shelf(
        &self,
        ctx: &Context<'_>,
        id: async_graphql::ID,
    ) -> async_graphql::Result<Option<library::Shelf>> {
        library::shelf(ctx, &id).await
    }
    #[graphql(guard = "ReadScope")]
    async fn series(
        &self,
        ctx: &Context<'_>,
        id: async_graphql::ID,
    ) -> async_graphql::Result<Option<library::Series>> {
        library::series(ctx, &id).await
    }
    #[graphql(name = "fetch__Series", guard = "ReadScope")]
    async fn fetch_series(
        &self,
        ctx: &Context<'_>,
        id: async_graphql::ID,
    ) -> async_graphql::Result<Option<library::Series>> {
        library::series(ctx, &id).await
    }
    #[graphql(name = "fetch__Work", guard = "ReadScope")]
    async fn fetch_work(
        &self,
        ctx: &Context<'_>,
        id: async_graphql::ID,
    ) -> async_graphql::Result<Option<library::Work>> {
        library::work(ctx, &id).await
    }
    #[graphql(name = "fetch__Shelf", guard = "ReadScope")]
    async fn fetch_shelf(
        &self,
        ctx: &Context<'_>,
        id: async_graphql::ID,
    ) -> async_graphql::Result<Option<library::Shelf>> {
        library::shelf(ctx, &id).await
    }
    #[graphql(name = "fetch__Manifestation", guard = "ReadScope")]
    async fn fetch_manifestation(
        &self,
        ctx: &Context<'_>,
        id: async_graphql::ID,
    ) -> async_graphql::Result<Option<library::Manifestation>> {
        library::manifestation(ctx, &id).await
    }
    #[graphql(
        guard = "ReadScope",
        complexity = "complexity::library_summary(shelf_ids.len(), child_complexity)?"
    )]
    async fn library_summary(
        &self,
        ctx: &Context<'_>,
        #[graphql(default)] shelf_ids: Vec<async_graphql::ID>,
    ) -> async_graphql::Result<library::LibrarySummary> {
        library::library_summary(ctx, &shelf_ids).await
    }
    #[graphql(
        guard = "ReadScope",
        complexity = "complexity::library_facets(child_complexity)?"
    )]
    async fn library_facets(
        &self,
        ctx: &Context<'_>,
        filter: Option<library::BooksFilter>,
    ) -> async_graphql::Result<library::LibraryFacets> {
        library::library_facets(ctx, filter).await
    }
    #[graphql(
        guard = "ReadScope",
        complexity = "complexity::page(first, child_complexity)?"
    )]
    async fn books(
        &self,
        ctx: &Context<'_>,
        first: i32,
        after: Option<String>,
        filter: Option<library::BooksFilter>,
        #[graphql(desc = "Omitted or null sort uses the installation default.")] sort: Option<
            Vec<library::SortLevel>,
        >,
    ) -> async_graphql::Result<async_graphql::connection::Connection<String, library::Manifestation>>
    {
        library::books(ctx, first, after, filter, sort).await
    }
    #[graphql(
        guard = "ReadScope",
        complexity = "complexity::page(first, child_complexity)?"
    )]
    async fn shelves(
        &self,
        ctx: &Context<'_>,
        first: i32,
        after: Option<String>,
    ) -> async_graphql::Result<async_graphql::connection::Connection<String, library::Shelf>> {
        library::shelves(ctx, first, after).await
    }
    #[graphql(
        guard = "ReadScope",
        complexity = "complexity::weighted(usize::from(crate::services::reader::SEARCH_LIMIT), child_complexity)?"
    )]
    async fn search(
        &self,
        ctx: &Context<'_>,
        q: String,
    ) -> async_graphql::Result<Vec<library::SearchHit>> {
        library::search(ctx, &q).await
    }
    #[graphql(
        guard = "ReadScope",
        complexity = "complexity::weighted(ids.len(), child_complexity)?"
    )]
    async fn author_labels(
        &self,
        ctx: &Context<'_>,
        ids: Vec<async_graphql::ID>,
    ) -> async_graphql::Result<Vec<library::Author>> {
        library::author_labels(ctx, &ids).await
    }
    #[graphql(
        guard = "ReadScope",
        complexity = "complexity::weighted(ids.len(), child_complexity)?"
    )]
    async fn series_labels(
        &self,
        ctx: &Context<'_>,
        ids: Vec<async_graphql::ID>,
    ) -> async_graphql::Result<Vec<library::Series>> {
        library::series_labels(ctx, &ids).await
    }
    #[graphql(
        guard = "ReadScope",
        complexity = "complexity::weighted(ids.len(), child_complexity)?"
    )]
    async fn shelf_labels(
        &self,
        ctx: &Context<'_>,
        ids: Vec<async_graphql::ID>,
    ) -> async_graphql::Result<Vec<library::Shelf>> {
        library::shelf_labels(ctx, &ids).await
    }
    #[graphql(
        guard = "ReadScope",
        complexity = "complexity::suggestions(limit, child_complexity)?"
    )]
    async fn author_suggestions(
        &self,
        ctx: &Context<'_>,
        q: String,
        limit: Option<i32>,
    ) -> async_graphql::Result<Vec<library::Author>> {
        library::author_suggestions(ctx, &q, limit).await
    }
    #[graphql(
        guard = "ReadScope",
        complexity = "complexity::suggestions(limit, child_complexity)?"
    )]
    async fn series_suggestions(
        &self,
        ctx: &Context<'_>,
        q: String,
        limit: Option<i32>,
    ) -> async_graphql::Result<Vec<library::Series>> {
        library::series_suggestions(ctx, &q, limit).await
    }
    #[graphql(
        guard = "ReadScope",
        complexity = "complexity::suggestions(limit, child_complexity)?"
    )]
    async fn genre_suggestions(
        &self,
        ctx: &Context<'_>,
        q: String,
        limit: Option<i32>,
    ) -> async_graphql::Result<Vec<library::Genre>> {
        library::genre_suggestions(ctx, &q, limit).await
    }
    #[graphql(
        guard = "ReadScope",
        complexity = "complexity::suggestions(limit, child_complexity)?"
    )]
    async fn mood_suggestions(
        &self,
        ctx: &Context<'_>,
        q: String,
        limit: Option<i32>,
    ) -> async_graphql::Result<Vec<library::Mood>> {
        library::mood_suggestions(ctx, &q, limit).await
    }
    #[graphql(
        guard = "ReadScope",
        complexity = "complexity::suggestions(limit, child_complexity)?"
    )]
    async fn tag_suggestions(
        &self,
        ctx: &Context<'_>,
        q: String,
        limit: Option<i32>,
    ) -> async_graphql::Result<Vec<library::Tag>> {
        library::tag_suggestions(ctx, &q, limit).await
    }
}

/// Schema for the authenticated browser API.
pub type AppSchema = Schema<Query, mutations::Mutation, EmptySubscription>;

/// Construct a schema with finite execution limits and an explicit admission policy.
#[must_use]
pub fn schema(policy: ExecutionPolicy) -> AppSchema {
    schema_builder(policy).finish()
}

fn schema_builder(
    policy: ExecutionPolicy,
) -> async_graphql::SchemaBuilder<Query, mutations::Mutation, EmptySubscription> {
    let builder = Schema::build(Query, mutations::Mutation, EmptySubscription)
        .limit_depth(complexity::DEPTH)
        .limit_complexity(complexity::LIMIT)
        .data(policy);
    if policy == ExecutionPolicy::Production {
        builder.disable_introspection()
    } else {
        builder
    }
}

fn safe_error(error: AppError) -> async_graphql::Error {
    // THREAT: internal Display text can contain credentials and database diagnostics.
    let (message, code) = match error {
        AppError::FieldValidation { detail, errors } => {
            let fields = errors
                .into_iter()
                .map(|(name, message)| {
                    (
                        async_graphql::Name::new(name),
                        async_graphql::Value::String(message),
                    )
                })
                .collect();
            return async_graphql::Error::new(detail).extend_with(|_, extensions| {
                extensions.set("code", "validation");
                extensions.set("errors", async_graphql::Value::Object(fields));
            });
        }
        AppError::Validation(detail) => {
            return async_graphql::Error::new(detail)
                .extend_with(|_, extensions| extensions.set("code", "validation"));
        }
        AppError::InvalidCursor => ("Invalid cursor.", "invalid-cursor"),
        AppError::Forbidden => ("Forbidden", "forbidden"),
        AppError::NotFound => ("Not found", "not-found"),
        AppError::IfMatchRequired => ("A baseline is required.", "if-match-required"),
        AppError::IfMatchMismatch => ("The baseline is stale.", "if-match-mismatch"),
        AppError::MalformedHeader(detail) => {
            return async_graphql::Error::new(detail)
                .extend_with(|_, extensions| extensions.set("code", "malformed-header"));
        }
        AppError::SystemShelfImmutable => {
            ("System shelf cannot be modified.", "system-shelf-immutable")
        }
        AppError::FieldLocked(fields) => {
            return async_graphql::Error::new("Metadata fields are locked.").extend_with(
                |_, extensions| {
                    extensions.set("code", "field-locked");
                    extensions.set("lockedFields", fields);
                },
            );
        }
        error => {
            tracing::error!(error = ?error, "GraphQL execution failed");
            ("An internal error occurred.", "internal")
        }
    };
    async_graphql::Error::new(message).extend_with(|_, extensions| extensions.set("code", code))
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Envelope {
    id: Option<String>,
    query: Option<String>,
    operation_name: Option<String>,
    #[serde(default)]
    variables: serde_json::Map<String, serde_json::Value>,
}

fn document(
    envelope: &Envelope,
    policy: ExecutionPolicy,
    documents: &BTreeMap<String, String>,
) -> Result<String, AppError> {
    // THREAT: submitted text never registers itself in the production document map.
    if policy == ExecutionPolicy::Production && envelope.query.is_some() {
        return Err(AppError::Validation(
            "Only trusted document IDs are accepted.".into(),
        ));
    }
    if let Some(id) = &envelope.id {
        return documents
            .get(id)
            .cloned()
            .ok_or_else(|| AppError::Validation("Unknown document ID.".into()));
    }
    if policy == ExecutionPolicy::Development
        && let Some(query) = &envelope.query
    {
        return Ok(query.clone());
    }
    Err(AppError::Validation(
        "A trusted document ID is required.".into(),
    ))
}

#[derive(Clone)]
struct Service {
    schema: AppSchema,
    policy: ExecutionPolicy,
    documents: Arc<BTreeMap<String, String>>,
}

fn is_read_only_query(request: &mut async_graphql::Request) -> bool {
    let operation_name = request.operation_name.take();
    // THREAT: Match the executor's operation selection and require CSRF when selection fails.
    let is_query = request.parsed_query().is_ok_and(|document| {
        let selected = match (&document.operations, operation_name.as_deref()) {
            (DocumentOperations::Single(operation), None) => Some(operation),
            (DocumentOperations::Multiple(operations), Some(name)) => operations.get(name),
            (DocumentOperations::Multiple(operations), None) if operations.len() == 1 => {
                operations.values().next()
            }
            _ => None,
        };
        selected.is_some_and(|operation| operation.node.ty == OperationType::Query)
    });
    request.operation_name = operation_name;
    is_query
}

#[utoipa::path(
    post, path = "/api/graphql", tag = "graphql",
    request_body = Object,
    responses(
        (status = 200, description = "GraphQL execution response", body = Object),
        (status = 401, description = "Authentication required", body = crate::openapi::ProblemDetails, content_type = "application/problem+json")
    ),
    security(("session_cookie" = []), ("device_token_bearer" = []), ("opds_basic" = []))
)]
async fn execute(
    State(state): State<AppState>,
    Extension(service): Extension<Service>,
    user: CurrentUser,
    session: Session,
    headers: HeaderMap,
    ApiJson(envelope): ApiJson<Envelope>,
) -> Result<impl axum::response::IntoResponse, AppError> {
    let text = document(&envelope, service.policy, &service.documents)?;
    let mut request = async_graphql::Request::new(text)
        .variables(async_graphql::Variables::from_json(
            serde_json::Value::Object(envelope.variables),
        ))
        .data(loaders::request_loader(user.clone(), state.clone()))
        .data(state.clone())
        .data(user)
        .data(state.pool);
    if let Some(name) = envelope.operation_name {
        request = request.operation_name(name);
    }
    if !is_read_only_query(&mut request) {
        verify_session_csrf(&session, &headers).await?;
    }
    let mut response = service.schema.execute(request.data(session)).await;
    for error in &mut response.errors {
        if error.extensions.is_none() {
            let mut extensions = async_graphql::ErrorExtensionValues::default();
            extensions.set("code", "validation");
            error.extensions = Some(extensions);
        }
    }
    Ok((
        [(axum::http::header::CACHE_CONTROL, "no-store")],
        GraphQLResponse::from(response),
    ))
}

pub(crate) fn router() -> OpenApiRouter<AppState> {
    let policy = ExecutionPolicy::for_build();
    #[expect(
        clippy::expect_used,
        reason = "The embedded trusted-document map is generated as valid JSON and drift-checked."
    )]
    let documents = serde_json::from_str(include_str!("../../graphql-documents.json"))
        .expect("The embedded trusted-document map must be valid JSON.");
    OpenApiRouter::new()
        .routes(routes!(execute))
        .layer(Extension(Service {
            schema: schema(policy),
            policy,
            documents: Arc::new(documents),
        }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::auth::token;
    use crate::models::device_token;
    use crate::test_support::{self, db};
    use axum_test::TestServer;
    use serde_json::json;
    use sqlx::PgPool;
    use tower_sessions::{MemoryStore, Session};

    async fn server(pool: &PgPool) -> (TestServer, String, uuid::Uuid) {
        let app = db::app_pool_for(pool).await;
        let (user_id, auth) = db::create_admin_and_basic_auth(&app).await;
        let mut state = test_support::test_state();
        state.pool = app;
        state.ingestion_pool = db::ingestion_pool_for(pool).await;
        let router = crate::build_router_with_session_store(state, MemoryStore::default());
        (TestServer::new(router), auth, user_id)
    }

    fn assert_problem(response: &axum_test::TestResponse, status: u16, slug: &str) {
        use crate::error::problems::PROBLEM_BASE;
        assert_eq!(response.status_code().as_u16(), status);
        assert_eq!(response.content_type(), "application/problem+json");
        assert_eq!(
            response.json::<serde_json::Value>()["type"],
            format!("{PROBLEM_BASE}/{slug}")
        );
    }

    #[sqlx::test(migrations = "./migrations")]
    async fn graphql_request_boundary(pool: PgPool) {
        use crate::error::problems::{
            CSRF_MISMATCH, CSRF_MISSING, INVALID_REQUEST_BODY, UNAUTHORIZED, VALIDATION,
        };
        let (server, auth, user_id) = server(&pool).await;
        let query = json!({"query":"{ viewer { id displayName email role isChild hasLocalPassword themePreference csrfToken } }"});
        assert_problem(
            &server.post("/api/graphql").json(&query).await,
            401,
            UNAUTHORIZED,
        );
        assert_problem(
            &server
                .post("/api/graphql")
                .add_header("authorization", "Bearer invalid")
                .json(&query)
                .await,
            401,
            UNAUTHORIZED,
        );
        let app = db::app_pool_for(&pool).await;
        let (secret, hash) = token::generate_device_token();
        let token =
            device_token::create_with_limit(&app, user_id, "graphql", &hash, &[Scope::Read], None)
                .await
                .unwrap();
        let bearer = format!("Bearer {}{}.{}", token::TOKEN_PREFIX, token.id, secret);
        let response = server
            .post("/api/graphql")
            .add_header("authorization", bearer.clone())
            .json(&query)
            .await;
        response.assert_status_ok();
        assert_eq!(
            response.json::<serde_json::Value>()["data"]["viewer"]["id"],
            id::User::encode(user_id).as_str()
        );
        for credential in [&bearer, &auth] {
            let visible: serde_json::Value = server
                .post("/api/graphql")
                .add_header("authorization", credential.clone())
                .json(&query)
                .await
                .json();
            assert_graph_ok(&visible);
            assert_eq!(
                visible["data"]["viewer"]["csrfToken"],
                serde_json::Value::Null
            );
            for field in ["emailVerified", "mailEnabled"] {
                let denied: serde_json::Value = server
                    .post("/api/graphql")
                    .add_header("authorization", credential.clone())
                    .json(&json!({"query":format!("{{ viewer {{ {field} }} }}")}))
                    .await
                    .json();
                assert_graph_code(&denied, "forbidden");
            }
        }
        assert!(
            response
                .header("content-security-policy")
                .to_str()
                .unwrap()
                .contains("default-src 'none'")
        );
        for (body, content_type, status) in [
            ("{".to_owned(), "application/json", 400),
            ("[]".to_owned(), "application/json", 422),
            (serde_json::to_string(&json!({"query": format!("{{ {} }}", (0..150_000).map(|i| format!("alias{i}: __typename")).collect::<Vec<_>>().join(" "))})).unwrap(), "application/json", 413),
            ("{}".to_owned(), "text/plain", 415),
        ] {
            let response = server
                .post("/api/graphql")
                .add_header("authorization", auth.clone())
                .text(body)
                .content_type(content_type)
                .await;
            assert_problem(&response, status, INVALID_REQUEST_BODY);
        }
        assert_problem(
            &server
                .post("/api/graphql")
                .add_header("authorization", auth.clone())
                .json(&json!({"id": "unknown-document"}))
                .await,
            422,
            VALIDATION,
        );
        let store = MemoryStore::default();
        let session = Session::new(None, std::sync::Arc::new(store.clone()), None);
        session.insert("user_id", user_id).await.unwrap();
        session.insert("session_version", 0_i32).await.unwrap();
        session
            .insert("signed_in_at", jiff::Timestamp::now())
            .await
            .unwrap();
        let csrf_token = "t".repeat(43);
        session.insert("csrf_token", &csrf_token).await.unwrap();
        session.save().await.unwrap();
        let mut state = test_support::test_state();
        state.pool = app;
        let session_server = TestServer::new(crate::build_router_with_session_store(state, store));
        let cookie = format!("id={}", session.id().unwrap());
        let post = |body: serde_json::Value| {
            session_server
                .post("/api/graphql")
                .add_header("cookie", cookie.clone())
                .json(&body)
        };
        let visible = post(query).await;
        visible.assert_status_ok();
        assert_eq!(visible.header("cache-control"), "no-store");
        let visible: serde_json::Value = visible.json();
        assert_graph_ok(&visible);
        assert_eq!(visible["data"]["viewer"]["csrfToken"], csrf_token);

        let theme_read = json!({"query":"{ viewer { themePreference } }"});
        let theme_write = "updateThemePreference(input: { themePreference: DARK }) { __typename ... on ThemePreferenceUpdated { viewer { themePreference } } }";
        let write = json!({"query":format!("mutation {{ {theme_write} }}")});
        for (csrf, status, slug) in [
            (None, 428, CSRF_MISSING),
            (Some("wrong"), 403, CSRF_MISMATCH),
        ] {
            let request = post(write.clone());
            let request = if let Some(csrf) = csrf {
                request.add_header("x-csrf-token", csrf)
            } else {
                request
            };
            assert_problem(&request.await, status, slug);
            let unchanged: serde_json::Value = post(theme_read.clone()).await.json();
            assert_graph_ok(&unchanged);
            assert_eq!(unchanged["data"]["viewer"]["themePreference"], "SYSTEM");
        }
        let multi = format!(
            "query ReadTheme {{ viewer {{ themePreference }} }} mutation SaveTheme {{ {theme_write} }}"
        );
        for body in [
            json!({"query":multi, "operationName":"SaveTheme"}),
            json!({"query":multi}),
        ] {
            assert_problem(&post(body).await, 428, CSRF_MISSING);
        }
        let selected = post(json!({"query":multi, "operationName":"ReadTheme"})).await;
        selected.assert_status_ok();
        let selected: serde_json::Value = selected.json();
        assert_graph_ok(&selected);
        assert_eq!(selected["data"]["viewer"]["themePreference"], "SYSTEM");
        assert_problem(
            &post(write.clone())
                .add_header("authorization", bearer)
                .await,
            428,
            CSRF_MISSING,
        );
        let saved = post(write).add_header("x-csrf-token", csrf_token).await;
        saved.assert_status_ok();
        let saved: serde_json::Value = saved.json();
        assert_graph_result(&saved, "updateThemePreference", "ThemePreferenceUpdated");
        assert_eq!(
            saved["data"]["updateThemePreference"]["viewer"]["themePreference"],
            "DARK"
        );
        let persisted: serde_json::Value = post(theme_read).await.json();
        assert_graph_ok(&persisted);
        assert_eq!(persisted["data"]["viewer"]["themePreference"], "DARK");
        mutation_scope_boundary(&pool).await;
        let error = safe_error(AppError::Internal(anyhow::anyhow!(
            "private-database-credential"
        )));
        assert_eq!(error.message, "An internal error occurred.");
        assert!(!format!("{error:?}").contains("private-database-credential"));
        let denied = safe_error(AppError::Forbidden);
        assert_eq!(
            denied.extensions.unwrap().get("code"),
            Some(&async_graphql::Value::from("forbidden"))
        );
        let fields = safe_error(AppError::FieldValidation {
            detail: "Invalid input".into(),
            errors: BTreeMap::from([("name".into(), "Required".into())]),
        });
        assert_eq!(fields.message, "Invalid input");
        let extensions = fields.extensions.unwrap();
        assert_eq!(
            extensions.get("code"),
            Some(&async_graphql::Value::from("validation"))
        );
        assert_eq!(
            extensions.get("errors"),
            Some(&async_graphql::value!({"name": "Required"}))
        );
    }

    // REV-REQ-0041 and REV-REQ-0074.
    #[sqlx::test(migrations = "./migrations")]
    async fn graphql_change_own_password_policy_and_ceiling(pool: PgPool) {
        let mut state = test_support::test_state();
        state.pool = db::app_pool_for(&pool).await;
        state.ingestion_pool = db::ingestion_pool_for(&pool).await;
        state.config.password_min_zxcvbn_score = 3;
        state.hash_limiter = crate::auth::password::HashLimiter::new(1);
        let email = "graph-password@example.test";
        let current = test_support::mail::PASSWORD;
        db::create_adult_with_password(&state.pool, "Graph password", email, current).await;

        let mut browser = TestServer::new(crate::build_router(state.clone()));
        browser.save_cookies();
        let csrf = test_support::mail::login(&browser, email, current).await;
        let mutation = "mutation($input: ChangeOwnPasswordInput!) { changeOwnPassword(input: $input) { __typename ... on PasswordChangeRefused { message } } }";
        let held = state.hash_limiter.acquire().await.unwrap();
        let too_long = tokio::time::timeout(
            std::time::Duration::from_secs(2),
            browser_graph(
                &browser,
                &csrf,
                mutation,
                json!({"input":{"currentPassword":current,"newPassword":"é".repeat(257)}}),
            ),
        )
        .await
        .unwrap();
        assert_graph_result(&too_long, "changeOwnPassword", "PasswordChangeRefused");
        assert_eq!(
            too_long["data"]["changeOwnPassword"]["message"],
            "password must be at most 256 characters"
        );
        drop(held);

        let weak = browser_graph(
            &browser,
            &csrf,
            mutation,
            json!({"input":{"currentPassword":current,"newPassword":"passwordpassword"}}),
        )
        .await;
        assert_graph_result(&weak, "changeOwnPassword", "PasswordChangeRefused");
        let fresh_browser = TestServer::new(crate::build_router(state));
        assert_eq!(
            fresh_browser
                .post("/auth/local/login")
                .json(&json!({"email":email,"password":current}))
                .await
                .status_code(),
            axum::http::StatusCode::NO_CONTENT
        );
    }

    fn assert_admitted(name: &str, admitted: &serde_json::Value) {
        let code = &admitted["errors"][0]["extensions"]["code"];
        assert_ne!(code, "forbidden", "{name}: {admitted}");
        assert_ne!(code, "validation", "{name}: {admitted}");
        assert_ne!(
            admitted["data"][name]["__typename"], "MetadataInvalid",
            "{name}: {admitted}"
        );
    }

    async fn mutation_scope_boundary(pool: &PgPool) {
        let fixture = reader_fixture(pool).await;
        let app = db::app_pool_for(pool).await;
        let mut credentials = Vec::new();
        for scope in [Scope::Read, Scope::Write] {
            let (secret, hash) = token::generate_device_token();
            let record = device_token::create_with_limit(
                &app,
                fixture.admin_id,
                "graph-scope",
                &hash,
                &[scope],
                None,
            )
            .await
            .unwrap();
            credentials.push(format!(
                "Bearer {}{}.{}",
                token::TOKEN_PREFIX,
                record.id,
                secret
            ));
        }
        let pending=sqlx::query_scalar!("SELECT id FROM metadata_versions WHERE manifestation_id=$1 AND status='pending'::metadata_review_status LIMIT 1",fixture.visible).fetch_one(pool).await.unwrap();
        let pending = id::MetadataVersion::encode(pending).as_str().to_owned();
        let id = id::Manifestation::encode(fixture.visible)
            .as_str()
            .to_owned();
        let baseline=reader_query(&fixture,&fixture.admin,TITLE_READ,json!({"id":id})).await["data"]["manifestation"]["metadata"]["etag"].clone();
        let mutations = mutation_shapes(&fixture, &pending, &baseline);
        let inventory = schema(ExecutionPolicy::Development)
            .execute("{ __type(name:\"Mutation\") { fields { name } } }")
            .await;
        assert_eq!(inventory.errors, []);
        let inventory = serde_json::to_value(inventory.data).unwrap();
        let roots: std::collections::BTreeSet<_> = inventory["__type"]["fields"]
            .as_array()
            .unwrap()
            .iter()
            .map(|field| field["name"].as_str().unwrap())
            .collect();
        let covered: std::collections::BTreeSet<_> =
            mutations.iter().map(|(name, _)| *name).collect();
        assert!(!roots.is_empty());
        assert_eq!(roots, covered);
        for (name, body) in &mutations {
            let query = if *name == "createShelf" {
                format!("mutation($shelfName:String!) {{ {body} }}")
            } else {
                format!("mutation {{ {body} }}")
            };
            for (index, auth) in credentials.iter().chain([&fixture.admin]).enumerate() {
                let shelf_name = format!("Scoped shelf {index}");
                let admitted =
                    reader_query(&fixture, auth, &query, json!({"shelfName":shelf_name})).await;
                if index == 0 || *name == "requestEmailVerification" {
                    assert_graph_code(&admitted, "forbidden");
                    continue;
                }
                assert_admitted(name, &admitted);
                if *name == "createShelf" {
                    assert_graph_ok(&admitted);
                    assert_eq!(admitted["data"][name]["shelf"]["name"], shelf_name);
                }
            }
            if matches!(
                *name,
                "updateMetadata"
                    | "refreshMetadata"
                    | "createShelf"
                    | "renameShelf"
                    | "deleteShelf"
                    | "acceptMetadataVersion"
                    | "acceptMetadataVersions"
                    | "rejectMetadataVersion"
                    | "rejectMetadataVersions"
                    | "reopenMetadataVersions"
                    | "revertMetadataField"
                    | "revertMetadataFields"
                    | "lockMetadataField"
                    | "unlockMetadataField"
                    | "setMetadataFieldLocks"
            ) {
                assert_graph_code(
                    &reader_query(
                        &fixture,
                        &fixture.child,
                        &query,
                        json!({"shelfName":"Child shelf"}),
                    )
                    .await,
                    "forbidden",
                );
            }
        }
        mutation_session_controls(pool, &id).await;
        mutation_child_controls(pool, &fixture, &id).await;

        preference_scope_boundary(&fixture, &credentials[0]).await;
        work_scope_boundary(&fixture).await;
    }

    async fn work_scope_boundary(fixture: &ReaderFixture) {
        let query = "query($id:ID!) { fetch__Work(id:$id) { id } }";
        let denied = schema(ExecutionPolicy::Development)
            .execute(
                async_graphql::Request::new(query)
                    .variables(async_graphql::Variables::from_json(
                        json!({"id":id::Work::encode(fixture.visible_work)}),
                    ))
                    .data(CurrentUser::without_scopes_for_test(fixture.admin_id)),
            )
            .await;
        assert_eq!(denied.errors.len(), 1);
        assert_eq!(
            denied.errors[0].extensions.as_ref().unwrap().get("code"),
            Some(&async_graphql::Value::from("forbidden"))
        );
        let hidden = reader_query(
            fixture,
            &fixture.child,
            query,
            json!({"id":id::Work::encode(fixture.hidden_work)}),
        )
        .await;
        assert_graph_ok(&hidden);
        assert!(hidden["data"]["fetch__Work"].is_null());
    }

    async fn preference_scope_boundary(fixture: &ReaderFixture, read_credential: &str) {
        let preference_read = "{ viewer { libraryPreferences { hiddenColumns density view sort { column direction } defaults { hiddenColumns density view sort { column direction } } } } }";
        let denied = schema(ExecutionPolicy::Development)
            .execute(
                async_graphql::Request::new(preference_read)
                    .data(CurrentUser::without_scopes_for_test(fixture.admin_id)),
            )
            .await;
        assert_eq!(denied.errors.len(), 1);
        assert_eq!(
            denied.errors[0].extensions.as_ref().unwrap().get("code"),
            Some(&async_graphql::Value::from("forbidden"))
        );
        let stored =
            |value: &serde_json::Value| value["data"]["viewer"]["libraryPreferences"].clone();
        let read = reader_query(fixture, read_credential, preference_read, json!({})).await;
        assert_graph_ok(&read);
        assert_eq!(stored(&read)["density"], "COMPACT");
        assert_eq!(
            stored(&read)["defaults"]["hiddenColumns"],
            json!(["SUBTITLE"])
        );
        let child_initial = reader_query(fixture, &fixture.child, preference_read, json!({})).await;
        assert_graph_ok(&child_initial);
        assert!(stored(&child_initial)["density"].is_null());
        let write = "mutation($input:UpdateLibraryPreferencesInput!) { updateLibraryPreferences(input:$input) { __typename ... on LibraryPreferencesUpdated { viewer { libraryPreferences { hiddenColumns density view sort { column direction } } } } } }";
        let written = |value: &serde_json::Value| {
            value["data"]["updateLibraryPreferences"]["viewer"]["libraryPreferences"].clone()
        };
        let child_write = reader_query(
            fixture,
            &fixture.child,
            write,
            json!({"input":{"density":"COMFORTABLE","columns":[{"column":"SUBTITLE","hidden":false}]}}),
        )
        .await;
        assert_graph_result(
            &child_write,
            "updateLibraryPreferences",
            "LibraryPreferencesUpdated",
        );
        assert_eq!(written(&child_write)["density"], "COMFORTABLE");
        assert_eq!(written(&child_write)["hiddenColumns"], json!([]));
        let unchanged = reader_query(fixture, &fixture.admin, preference_read, json!({})).await;
        assert_eq!(stored(&unchanged)["density"], "COMPACT");
        assert!(stored(&unchanged)["hiddenColumns"].is_null());
        let reset = reader_query(
            fixture,
            &fixture.child,
            write,
            json!({"input":{"density":null}}),
        )
        .await;
        assert_graph_result(
            &reset,
            "updateLibraryPreferences",
            "LibraryPreferencesUpdated",
        );
        assert!(written(&reset)["density"].is_null());
        assert_eq!(written(&reset)["hiddenColumns"], json!([]));
        for input in [
            json!({}),
            json!({"density":"COMPACT","sort":[]}),
            json!({"columns":[{"column":"AUTHORS","hidden":true},{"column":"AUTHORS","hidden":false}]}),
            json!({"resetHiddenColumns":true,"columns":[]}),
        ] {
            assert_graph_result(
                &reader_query(fixture, &fixture.child, write, json!({"input":input})).await,
                "updateLibraryPreferences",
                "LibraryPreferencesInvalid",
            );
        }
        let after_refusal = reader_query(fixture, &fixture.child, preference_read, json!({})).await;
        assert!(stored(&after_refusal)["density"].is_null());
        assert_eq!(stored(&after_refusal)["hiddenColumns"], json!([]));
        let missing = id::Manifestation::encode(uuid::Uuid::new_v4());
        assert_graph_result(
            &reader_query(
                fixture,
                &fixture.admin,
                "mutation($id:ID!) { refreshMetadata(input:{id:$id}) { __typename } }",
                json!({"id":missing}),
            )
            .await,
            "refreshMetadata",
            "NotFound",
        );
    }

    fn metadata_mutation_shapes(id: &str, pending: &str) -> Vec<(&'static str, String)> {
        vec![
            (
                "acceptMetadataVersions",
                format!(
                    "acceptMetadataVersions(input:{{id:\"{id}\",versionIds:[\"{pending}\"]}}) {{ __typename }}"
                ),
            ),
            (
                "acceptMetadataVersion",
                format!(
                    "acceptMetadataVersion(input:{{id:\"{id}\",versionId:\"{pending}\"}}) {{ __typename }}"
                ),
            ),
            (
                "rejectMetadataVersions",
                format!(
                    "rejectMetadataVersions(input:{{id:\"{id}\",versionIds:[\"{pending}\"]}}) {{ __typename }}"
                ),
            ),
            (
                "reopenMetadataVersions",
                format!(
                    "reopenMetadataVersions(input:{{id:\"{id}\",versionIds:[\"{pending}\"]}}) {{ __typename }}"
                ),
            ),
            (
                "rejectMetadataVersion",
                format!(
                    "rejectMetadataVersion(input:{{id:\"{id}\",versionId:\"{pending}\"}}) {{ __typename }}"
                ),
            ),
            (
                "revertMetadataField",
                format!(
                    "revertMetadataField(input:{{id:\"{id}\",fieldName:\"subtitle\"}}) {{ __typename }}"
                ),
            ),
            (
                "revertMetadataFields",
                format!(
                    "revertMetadataFields(input:{{id:\"{id}\",fields:[{{fieldName:\"subtitle\"}}]}}) {{ __typename }}"
                ),
            ),
            (
                "lockMetadataField",
                format!(
                    "lockMetadataField(input:{{id:\"{id}\",fieldName:\"subtitle\"}}) {{ __typename }}"
                ),
            ),
            (
                "unlockMetadataField",
                format!(
                    "unlockMetadataField(input:{{id:\"{id}\",fieldName:\"subtitle\"}}) {{ __typename }}"
                ),
            ),
            (
                "setMetadataFieldLocks",
                format!(
                    "setMetadataFieldLocks(input:{{id:\"{id}\",locked:false}}) {{ __typename }}"
                ),
            ),
        ]
    }

    fn mutation_shapes(
        fixture: &ReaderFixture,
        pending: &str,
        baseline: &serde_json::Value,
    ) -> Vec<(&'static str, String)> {
        let id = id::Manifestation::encode(fixture.visible)
            .as_str()
            .to_owned();
        let shelf = id::Shelf::encode(fixture.shelf_a).as_str().to_owned();
        let delete_shelf = id::Shelf::encode(fixture.shelf_b).as_str().to_owned();
        let tag = serde_json::to_string(&baseline).unwrap();
        let mut shapes = vec![
            (
                "updateThemePreference",
                "updateThemePreference(input: { themePreference: DARK }) { __typename }".to_owned(),
            ),
            (
                "updateMetadataReviewPreferences",
                "updateMetadataReviewPreferences(input: { highlightChanges: true }) { __typename }"
                    .to_owned(),
            ),
            (
                "requestEmailVerification",
                "requestEmailVerification { __typename }".to_owned(),
            ),
            (
                "changeOwnPassword",
                "changeOwnPassword(input: { currentPassword: \"test-current\", newPassword: \"test-next\" }) { __typename }".to_owned(),
            ),
            (
                "updateLibraryPreferences",
                "updateLibraryPreferences(input: { density: COMPACT }) { __typename }".to_owned(),
            ),
            (
                "refreshMetadata",
                format!("refreshMetadata(input:{{id:\"{id}\"}}) {{ __typename }}"),
            ),
            (
                "updateMetadata",
                format!(
                    "updateMetadata(input:{{id:\"{id}\",baseline:{tag},patch:{{title:\"Scoped\"}}}}) {{ __typename }}"
                ),
            ),
            (
                "updateReadingState",
                format!("updateReadingState(input:{{id:\"{id}\",baseline:{tag},patch:{{notes:\"Scoped\"}}}}) {{ __typename }}"),
            ),
            (
                "createShelf",
                "createShelf(input:{name:$shelfName}) { ... on ShelfCreated { shelf { id name } } }".to_owned(),
            ),
            (
                "renameShelf",
                format!("renameShelf(input:{{id:\"{shelf}\",name:\"Scoped rename\"}}) {{ __typename }}"),
            ),
            (
                "deleteShelf",
                format!("deleteShelf(input:{{id:\"{delete_shelf}\"}}) {{ __typename }}"),
            ),
            (
                "addShelfItem",
                format!(
                    "addShelfItem(input:{{shelfId:\"{shelf}\",manifestationId:\"{id}\"}}) {{ __typename }}"
                ),
            ),
            (
                "removeShelfItem",
                format!(
                    "removeShelfItem(input:{{shelfId:\"{shelf}\",manifestationId:\"{id}\"}}) {{ __typename }}"
                ),
            ),
        ];
        shapes.extend(metadata_mutation_shapes(&id, pending));
        shapes
    }
    async fn mutation_session_controls(pool: &PgPool, id: &str) {
        for (name, admin) in [
            ("graph-write-session", false),
            ("graph-admin-session", true),
        ] {
            let (user, browser, csrf) = editing_browser(pool, name).await;
            if admin {
                sqlx::query!("UPDATE users SET role = 'admin' WHERE id = $1", user)
                    .execute(pool)
                    .await
                    .unwrap();
            }
            let current = browser_graph(&browser, &csrf, TITLE_READ, json!({"id":id})).await;
            let saved = browser_graph(&browser, &csrf, TITLE_SAVE, json!({"id":id,"baseline":current["data"]["manifestation"]["metadata"]["etag"],"patch":{"title":name}})).await;
            assert_graph_result(&saved, "updateMetadata", "MetadataSaved");
            let requested = browser_graph(
                &browser,
                &csrf,
                "mutation { requestEmailVerification { __typename } }",
                json!({}),
            )
            .await;
            assert_graph_result(&requested, "requestEmailVerification", "MailUnavailable");
        }
    }
    async fn mutation_child_controls(pool: &PgPool, fixture: &ReaderFixture, id: &str) {
        let shelf = id::Shelf::encode(fixture.shelf_a).as_str().to_owned();
        let own = reader_query(fixture, &fixture.child, READING_READ, json!({"id":id})).await;
        let child_saved=reader_query(fixture,&fixture.child,READING_SAVE,json!({"id":id,"baseline":own["data"]["manifestation"]["readingState"]["etag"],"patch":{"notes":"Child's change"}})).await;
        assert_graph_result(&child_saved, "updateReadingState", "ReadingStateUpdated");
        let adult = reader_query(fixture, &fixture.admin, READING_READ, json!({"id":id})).await;
        assert_eq!(
            adult["data"]["manifestation"]["readingState"]["notes"],
            "Admin note"
        );
        let hidden = id::Manifestation::encode(fixture.hidden);
        assert_graph_result(&reader_query(fixture,&fixture.child,READING_SAVE,json!({"id":hidden,"baseline":own["data"]["manifestation"]["readingState"]["etag"],"patch":{"notes":"Hidden"}})).await,"updateReadingState","NotFound");
        let membership = "mutation($shelf:ID!,$id:ID!) { addShelfItem(input:{shelfId:$shelf,manifestationId:$id}) { __typename } }";
        assert_graph_result(
            &reader_query(
                fixture,
                &fixture.child,
                membership,
                json!({"shelf":id::Shelf::encode(fixture.child_shelf),"id":id}),
            )
            .await,
            "addShelfItem",
            "ShelfItemAdded",
        );
        assert_graph_result(
            &reader_query(
                fixture,
                &fixture.child,
                membership,
                json!({"shelf":id::Shelf::encode(fixture.child_shelf),"id":hidden}),
            )
            .await,
            "addShelfItem",
            "NotFound",
        );
        assert_graph_result(
            &reader_query(
                fixture,
                &fixture.admin,
                membership,
                json!({"shelf":id::Shelf::encode(fixture.other_shelf),"id":id}),
            )
            .await,
            "addShelfItem",
            "NotFound",
        );
        sqlx::query!(
            "UPDATE shelves SET is_system=TRUE WHERE id=$1",
            fixture.shelf_a
        )
        .execute(pool)
        .await
        .unwrap();
        for (field, query) in [
            (
                "renameShelf",
                format!(
                    "mutation {{ renameShelf(input:{{id:\"{shelf}\",name:\"Refused\"}}) {{ __typename }} }}"
                ),
            ),
            (
                "deleteShelf",
                format!("mutation {{ deleteShelf(input:{{id:\"{shelf}\"}}) {{ __typename }} }}"),
            ),
        ] {
            assert_graph_result(
                &reader_query(fixture, &fixture.admin, &query, json!({})).await,
                field,
                "SystemShelfImmutable",
            );
        }
    }
    async fn editing_browser(pool: &PgPool, name: &str) -> (uuid::Uuid, TestServer, String) {
        let app = db::app_pool_for(pool).await;
        let ing = db::ingestion_pool_for(pool).await;
        let email = format!("{name}@example.test");
        let user =
            db::create_adult_with_password(&app, name, &email, test_support::mail::PASSWORD).await;
        let mut server = db::server_with_real_pools(&app, &ing);
        server.save_cookies();
        let csrf = test_support::mail::login(&server, &email, test_support::mail::PASSWORD).await;
        (user, server, csrf)
    }
    async fn browser_graph(
        server: &TestServer,
        csrf: &str,
        query: &str,
        variables: serde_json::Value,
    ) -> serde_json::Value {
        let response = server
            .post("/api/graphql")
            .add_header("x-csrf-token", csrf.to_owned())
            .json(&json!({"query":query,"variables":variables}))
            .await;
        response.assert_status_ok();
        response.json()
    }
    fn assert_graph_ok(value: &serde_json::Value) {
        assert!(value.get("errors").is_none(), "{value}");
    }
    fn assert_graph_code(value: &serde_json::Value, code: &str) {
        assert_eq!(value["errors"][0]["extensions"]["code"], code, "{value}");
    }
    fn assert_graph_result(value: &serde_json::Value, field: &str, typename: &str) {
        assert_graph_ok(value);
        assert_eq!(value["data"][field]["__typename"], typename, "{value}");
    }

    // REV-REQ-0100 criterion 5.
    #[sqlx::test(migrations = "./migrations")]
    async fn shelf_name_conflicts_are_typed(pool: PgPool) {
        let (owner, server, csrf) = editing_browser(&pool, "shelf-name-conflicts").await;
        db::create_shelf(&pool, owner, "Café").await;
        let other = db::create_shelf(&pool, owner, "Other").await;
        let other = id::Shelf::encode(other).as_str().to_owned();
        let read = "query { shelves(first:10) { edges { node { id name itemCount } } } }";
        let before = browser_graph(&server, &csrf, read, json!({})).await;
        assert_graph_ok(&before);
        for (field, query, variables) in [
            (
                "createShelf",
                "mutation($name:String!) { createShelf(input:{name:$name}) { __typename ... on ShelfNameTaken { message } } }",
                json!({"name":"CAFE"}),
            ),
            (
                "renameShelf",
                "mutation($id:ID!,$name:String!) { renameShelf(input:{id:$id,name:$name}) { __typename ... on ShelfNameTaken { message } } }",
                json!({"id":other,"name":"CAFE"}),
            ),
        ] {
            let result = browser_graph(&server, &csrf, query, variables).await;
            assert_graph_result(&result, field, "ShelfNameTaken");
            assert_eq!(
                result["data"][field]["message"],
                "You already have a shelf with this name."
            );
        }
        let after = browser_graph(&server, &csrf, read, json!({})).await;
        assert_graph_ok(&after);
        assert_eq!(after["data"], before["data"]);
    }
    const TITLE_READ: &str =
        "query($id: ID!) { manifestation(id: $id) { metadata { title etag } } }";
    const TITLE_SAVE: &str = "mutation($id: ID!, $baseline: ETag!, $patch: MetadataPatch!) { updateMetadata(input: {id: $id, baseline: $baseline, patch: $patch}) { __typename ... on MetadataSaved { manifestation { metadata { title etag } } } } }";
    const READING_READ: &str = "query($id: ID!) { manifestation(id: $id) { readingState { id notes rating status etag } } }";
    const READING_SAVE: &str = "mutation($id: ID!, $baseline: ETag!, $patch: ReadingPatch!) { updateReadingState(input:{id:$id,baseline:$baseline,patch:$patch}) { __typename ... on ReadingStateUpdated { manifestation { id readingState { id notes rating status etag } } } } }";
    fn assert_request_error(value: &serde_json::Value) {
        assert!(
            value["errors"]
                .as_array()
                .is_some_and(|errors| !errors.is_empty()),
            "{value}"
        );
        assert!(
            value.get("data").is_none_or(serde_json::Value::is_null),
            "{value}"
        );
    }

    // REV-REQ-0095/0096/0082 GraphQL preconditions; data-integrity boundary for selected revisions and explicit resend.
    #[sqlx::test(migrations = "./migrations")]
    async fn graphql_edit_baselines(pool: PgPool) {
        let (_, server, csrf) = editing_browser(&pool, "graph-edits").await;
        let ing = db::ingestion_pool_for(&pool).await;
        let (_, edition) = db::insert_work_and_manifestation(&ing, "graph-edits").await;
        let id = id::Manifestation::encode(edition);
        let vars = json!({"id":id});
        let initial = browser_graph(&server, &csrf, TITLE_READ, vars.clone()).await;
        assert_graph_ok(&initial);
        let original = initial["data"]["manifestation"]["metadata"].clone();
        assert_eq!(original.as_object().unwrap().len(), 2);
        let attempt = json!({"id":id,"baseline":original["etag"],"patch":{"title":"Edited title"}});
        let mut missing = attempt.clone();
        missing["baseline"] = serde_json::Value::Null;
        assert_request_error(&browser_graph(&server, &csrf, TITLE_SAVE, missing).await);
        let mut omitted = attempt.clone();
        omitted.as_object_mut().unwrap().remove("baseline");
        assert_request_error(&browser_graph(&server, &csrf, TITLE_SAVE, omitted).await);
        let mut weak = attempt.clone();
        weak["baseline"] = json!("weak");
        let weak = browser_graph(&server, &csrf, TITLE_SAVE, weak).await;
        assert_request_error(&weak);
        assert_graph_code(&weak, "validation");
        let mut stale = attempt.clone();
        stale["baseline"] = json!("\"stale\"");
        assert_graph_result(
            &browser_graph(&server, &csrf, TITLE_SAVE, stale).await,
            "updateMetadata",
            "StaleBaseline",
        );
        let mut stale_invalid = attempt.clone();
        stale_invalid["baseline"] = json!("\"stale\"");
        stale_invalid["patch"] = json!({});
        assert_graph_result(
            &browser_graph(&server, &csrf, TITLE_SAVE, stale_invalid).await,
            "updateMetadata",
            "StaleBaseline",
        );
        let unchanged = browser_graph(&server, &csrf, TITLE_READ, vars.clone()).await;
        assert_eq!(unchanged["data"]["manifestation"]["metadata"], original);
        let saved = browser_graph(&server, &csrf, TITLE_SAVE, attempt.clone()).await;
        assert_graph_result(&saved, "updateMetadata", "MetadataSaved");
        let ack = &saved["data"]["updateMetadata"]["manifestation"]["metadata"];
        assert_eq!(ack["title"], "Edited title");
        assert_ne!(ack["etag"], original["etag"]);
        let matched = browser_graph(&server, &csrf, TITLE_READ, vars.clone()).await;
        assert_eq!(*ack, matched["data"]["manifestation"]["metadata"]);
        assert_graph_result(
            &browser_graph(&server, &csrf, TITLE_SAVE, attempt).await,
            "updateMetadata",
            "StaleBaseline",
        );
        let sparse = "mutation($id:ID!, $baseline:ETag!, $patch:MetadataPatch!) { updateMetadata(input:{id:$id,baseline:$baseline,patch:$patch}) { ... on MetadataSaved { manifestation { metadata { title subtitle etag } } } } }";
        let subtitle = browser_graph(
            &server,
            &csrf,
            sparse,
            json!({"id":id,"baseline":ack["etag"],"patch":{"subtitle":"Keep"}}),
        )
        .await;
        assert_graph_ok(&subtitle);
        let retained = browser_graph(&server,&csrf,sparse,json!({"id":id,"baseline":subtitle["data"]["updateMetadata"]["manifestation"]["metadata"]["etag"],"patch":{"title":"Still edited"}})).await;
        assert_graph_ok(&retained);
        assert_eq!(
            retained["data"]["updateMetadata"]["manifestation"]["metadata"]["subtitle"],
            "Keep"
        );
        let cleared = browser_graph(&server,&csrf,sparse,json!({"id":id,"baseline":retained["data"]["updateMetadata"]["manifestation"]["metadata"]["etag"],"patch":{"subtitle":null}})).await;
        assert_graph_ok(&cleared);
        assert!(
            cleared["data"]["updateMetadata"]["manifestation"]["metadata"]["subtitle"].is_null()
        );
        let shared = cleared["data"]["updateMetadata"]["manifestation"]["metadata"]["etag"].clone();
        let (left, right) = tokio::join!(
            browser_graph(
                &server,
                &csrf,
                TITLE_SAVE,
                json!({"id":id,"baseline":shared,"patch":{"title":"Left"}})
            ),
            browser_graph(
                &server,
                &csrf,
                TITLE_SAVE,
                json!({"id":id,"baseline":shared,"patch":{"title":"Right"}})
            )
        );
        let outcomes: std::collections::BTreeSet<_> = [&left, &right]
            .into_iter()
            .map(|value| {
                assert_graph_ok(value);
                value["data"]["updateMetadata"]["__typename"]
                    .as_str()
                    .unwrap()
                    .to_owned()
            })
            .collect();
        assert_eq!(
            outcomes,
            ["MetadataSaved", "StaleBaseline"]
                .map(str::to_owned)
                .into_iter()
                .collect()
        );
        let now = browser_graph(&server, &csrf, TITLE_READ, vars.clone()).await;
        let names: Vec<_> = (0..22).map(|n| format!("Author {n:02}")).collect();
        let author_save = "mutation($id:ID!, $baseline:ETag!, $patch:MetadataPatch!) { updateMetadata(input:{id:$id,baseline:$baseline,patch:$patch}) { ... on MetadataSaved { manifestation { metadata { etag authors(first:20) { edges { cursor node { name } } pageInfo { hasNextPage hasPreviousPage endCursor } } } } } } }";
        let authors = browser_graph(&server,&csrf,author_save,json!({"id":id,"baseline":now["data"]["manifestation"]["metadata"]["etag"],"patch":{"contributors":{"author":names}}})).await;
        assert_graph_ok(&authors);
        let first = &authors["data"]["updateMetadata"]["manifestation"]["metadata"];
        assert_eq!(first["authors"]["edges"].as_array().unwrap().len(), 20);
        assert_eq!(first["authors"]["pageInfo"]["hasNextPage"], true);
        let pages = "query($id:ID!, $after:String) { manifestation(id:$id) { metadata { etag authors(first:20,after:$after) { edges { node { name } } pageInfo { hasNextPage hasPreviousPage } } one:authors(first:1) { edges { node { name } } } two:authors(first:2,after:$after) { edges { node { name } } } } } }";
        let rest = browser_graph(
            &server,
            &csrf,
            pages,
            json!({"id":id,"after":first["authors"]["pageInfo"]["endCursor"]}),
        )
        .await;
        assert_graph_ok(&rest);
        let rest = &rest["data"]["manifestation"]["metadata"];
        assert_eq!(rest["etag"], first["etag"]);
        assert_eq!(rest["authors"]["edges"].as_array().unwrap().len(), 2);
        assert_eq!(rest["authors"]["pageInfo"]["hasNextPage"], false);
        assert_eq!(rest["authors"]["pageInfo"]["hasPreviousPage"], true);
        assert_eq!(rest["one"]["edges"][0]["node"]["name"], "Author 00");
        assert_eq!(rest["two"]["edges"][0]["node"]["name"], "Author 20");
        let revised = browser_graph(&server,&csrf,author_save,json!({"id":id,"baseline":first["etag"],"patch":{"contributors":{"author":["Changed author"]}}})).await;
        assert_graph_ok(&revised);
        assert_ne!(
            revised["data"]["updateMetadata"]["manifestation"]["metadata"]["etag"],
            first["etag"]
        );
        let read = browser_graph(&server, &csrf, READING_READ, vars.clone()).await;
        let original_reading = &read["data"]["manifestation"]["readingState"];
        assert!(
            original_reading["id"]
                .as_str()
                .unwrap()
                .starts_with("reading_rev_")
        );
        let (_, another_edition) =
            db::insert_work_and_manifestation(&ing, "same-reading-values").await;
        let other_book = browser_graph(
            &server,
            &csrf,
            READING_READ,
            json!({"id":id::Manifestation::encode(another_edition)}),
        )
        .await;
        let (_, other_browser, other_csrf) = editing_browser(&pool, "other-reader").await;
        let other_reader =
            browser_graph(&other_browser, &other_csrf, READING_READ, vars.clone()).await;
        for other in [other_book, other_reader] {
            assert_graph_ok(&other);
            let revision = &other["data"]["manifestation"]["readingState"];
            assert_eq!(revision["etag"], original_reading["etag"]);
            assert_ne!(revision["id"], original_reading["id"]);
        }
        for baseline in [serde_json::Value::Null, json!("W/\"tag\"")] {
            assert_request_error(
                &browser_graph(
                    &server,
                    &csrf,
                    READING_SAVE,
                    json!({"id":id,"baseline":baseline,"patch":{"notes":"Refused"}}),
                )
                .await,
            );
        }
        assert_request_error(
            &browser_graph(
                &server,
                &csrf,
                READING_SAVE,
                json!({"id":id,"patch":{"notes":"Refused"}}),
            )
            .await,
        );
        let attempt = json!({"id":id,"baseline":original_reading["etag"],"patch":{"notes":"Notes","rating":3,"status":"READING"}});
        let read_saved = browser_graph(&server, &csrf, READING_SAVE, attempt.clone()).await;
        assert_graph_result(&read_saved, "updateReadingState", "ReadingStateUpdated");
        let read_saved = &read_saved["data"]["updateReadingState"]["manifestation"]["readingState"];
        assert_eq!(read_saved["notes"], "Notes");
        assert_eq!(read_saved["rating"], 3);
        assert_eq!(read_saved["status"], "READING");
        assert_ne!(read_saved["id"], original_reading["id"]);
        let mut stale = attempt;
        stale["patch"] = json!({"rating":0});
        assert_graph_result(
            &browser_graph(&server, &csrf, READING_SAVE, stale).await,
            "updateReadingState",
            "StaleBaseline",
        );
        let read_back = browser_graph(&server, &csrf, READING_READ, vars.clone()).await;
        assert_graph_ok(&read_back);
        assert_eq!(
            read_saved,
            &read_back["data"]["manifestation"]["readingState"]
        );
        let notes_clear = browser_graph(
            &server,
            &csrf,
            READING_SAVE,
            json!({"id":id,"baseline":read_saved["etag"],"patch":{"notes":null}}),
        )
        .await;
        assert_graph_result(&notes_clear, "updateReadingState", "ReadingStateUpdated");
        let cleared = &notes_clear["data"]["updateReadingState"]["manifestation"]["readingState"];
        assert!(cleared["notes"].is_null());
        assert_eq!(cleared["rating"], 3);
    }

    async fn seed_structured_proposals(pool: &PgPool, edition: uuid::Uuid) {
        use crate::services::metadata::{
            draft,
            extractor::{ExtractedMetadata, SeriesInfo, UnmappedContributor},
        };

        let metadata = ExtractedMetadata {
            series: Some(SeriesInfo {
                name: "Imported series".into(),
                position: Some(2.5),
            }),
            unmapped_contributors: vec![
                UnmappedContributor {
                    name: "Imported contributor".into(),
                    code: Some("ill".into()),
                },
                UnmappedContributor {
                    name: "Uncredited role".into(),
                    code: None,
                },
            ],
            title: None,
            sort_title: None,
            subtitle: None,
            description: None,
            language: None,
            creators: vec![],
            pages: None,
            publisher: None,
            pub_date: None,
            isbn_10: None,
            isbn_13: None,
            subjects: vec![],
            inversion: None,
            confidence: 0.5,
        };
        let mut connection = pool.acquire().await.unwrap();
        draft::write_drafts(&mut connection, edition, &metadata)
            .await
            .unwrap();
    }

    async fn trusted_editing_input(
        text: &str,
        app: &PgPool,
        shelf: uuid::Uuid,
        edition: uuid::Uuid,
        version: uuid::Uuid,
        baseline: &serde_json::Value,
        patch: &serde_json::Value,
    ) -> serde_json::Value {
        let id = id::Manifestation::encode(edition);
        let shelf_id = id::Shelf::encode(shelf);
        let version_id = id::MetadataVersion::encode(version);
        if text.contains("updateMetadata(") || text.contains("updateReadingState(") {
            json!({"id":id,"baseline":baseline,"patch":patch})
        } else if text.contains("refreshMetadata(") {
            json!({"id":id})
        } else if text.contains("acceptMetadataVersion(") || text.contains("rejectMetadataVersion(")
        {
            json!({"id":id,"versionId":version_id})
        } else if text.contains("acceptMetadataVersions(")
            || text.contains("rejectMetadataVersions(")
            || text.contains("reopenMetadataVersions(")
        {
            json!({"id":id,"versionIds":[version_id]})
        } else if text.contains("revertMetadataFields(") {
            json!({"id":id,"fields":[{"fieldName":"description","versionId":version_id}]})
        } else if text.contains("setMetadataFieldLocks(") {
            json!({"id":id,"locked":true})
        } else if text.contains("revertMetadataField(") {
            json!({"id":id,"fieldName":"description","versionId":version_id})
        } else if text.contains("lockMetadataField(") {
            json!({"id":id,"fieldName":"description"})
        } else if text.contains("createShelf(") {
            json!({"name":"Trusted shelf change"})
        } else if text.contains("renameShelf(") {
            json!({"id":shelf_id,"name":"Trusted shelf change"})
        } else if text.contains("deleteShelf(") {
            json!({"id":shelf_id})
        } else if text.contains("removeShelfItem(") {
            db::add_to_shelf(app, shelf, edition).await;
            json!({"shelfId":shelf_id,"manifestationId":id})
        } else if text.contains("addShelfItem(") {
            json!({"shelfId":shelf_id,"manifestationId":id})
        } else if text.contains("updateLibraryPreferences(") {
            json!({"density":"COMPACT","columns":[{"column":"SUBTITLE","hidden":false}]})
        } else if text.contains("updateThemePreference(") {
            json!({"themePreference":"DARK"})
        } else if text.contains("updateMetadataReviewPreferences(") {
            json!({"highlightChanges":true})
        } else if text.contains("changeOwnPassword(") {
            json!({"currentPassword":test_support::mail::PASSWORD,"newPassword":format!("{} cedar", test_support::mail::PASSWORD)})
        } else {
            serde_json::Value::Null
        }
    }

    async fn trusted_editing_document(pool: &PgPool, document_id: &str, text: &str) {
        let fixture_name = format!("trusted-{}", uuid::Uuid::new_v4());
        let (user, server, csrf) = editing_browser(pool, &fixture_name).await;
        let app = db::app_pool_for(pool).await;
        let ing = db::ingestion_pool_for(pool).await;
        let (_, edition) = db::insert_work_and_manifestation(&ing, &fixture_name).await;
        let shelf = db::create_shelf(&app, user, "Trusted shelf").await;
        let id = id::Manifestation::encode(edition);
        if text.contains("unlockMetadataField(") {
            let locked = browser_graph(&server, &csrf, "mutation($id:ID!) { lockMetadataField(input:{id:$id,fieldName:\"description\"}) { __typename } }", json!({"id":id})).await;
            assert_graph_result(&locked, "lockMetadataField", "MetadataFieldLockAdded");
        }
        let version = sqlx::query_scalar!("INSERT INTO metadata_versions (manifestation_id, source, field_name, new_value, value_hash, match_type, status, confidence_score) VALUES ($1, 'openlibrary', 'description', to_jsonb('Trusted proposal'::text), decode('00000001', 'hex'), 'title', 'pending'::metadata_review_status, 0.5) RETURNING id", edition).fetch_one(&ing).await.unwrap();
        if text.contains("reopenMetadataVersions(") {
            let rejected = browser_graph(&server, &csrf, "mutation($id:ID!,$versionId:ID!) { rejectMetadataVersion(input:{id:$id,versionId:$versionId}) { __typename } }", json!({"id":id,"versionId":id::MetadataVersion::encode(version)})).await;
            assert_graph_result(
                &rejected,
                "rejectMetadataVersion",
                "MetadataVersionRejected",
            );
        }
        if text.contains("pending(") {
            seed_structured_proposals(&ing, edition).await;
        }
        let current = browser_graph(&server, &csrf, TITLE_READ, json!({"id":id})).await;
        let mut baseline = current["data"]["manifestation"]["metadata"]["etag"].clone();
        let mut patch = json!({"title":"Trusted title"});
        if text.contains("updateReadingState(") {
            let reading = browser_graph(&server, &csrf, READING_READ, json!({"id":id})).await;
            baseline = reading["data"]["manifestation"]["readingState"]["etag"].clone();
            patch = json!({"notes":"Trusted reading","status":"READING"});
        } else if text.contains("mutationsSaveAuthorsMutation") {
            patch = json!({"contributors":{"author":["Trusted author"]}});
        }
        let shelf_id = id::Shelf::encode(shelf);
        let version_id = id::MetadataVersion::encode(version);
        let input =
            trusted_editing_input(text, &app, shelf, edition, version, &baseline, &patch).await;
        let response=server.post("/api/graphql").add_header("x-csrf-token",csrf).json(&json!({"id":document_id,"variables":{
            "id":id,"shelfId":shelf_id,"name":"Trusted shelf change","input":input,"connections":[],
            "baseline":baseline,"patch":patch,
            "versionId":version_id,"fieldName":"description","first":20,"count":20
        }})).await;
        response.assert_status_ok();
        let body: serde_json::Value = response.json();
        assert_graph_ok(&body);
        for result in body["data"]
            .as_object()
            .into_iter()
            .flat_map(|data| data.values())
        {
            assert!(
                !matches!(
                    result["__typename"].as_str(),
                    Some(
                        "NotFound"
                            | "SystemShelfImmutable"
                            | "ShelfNameInvalid"
                            | "ShelfNameTaken"
                            | "StaleBaseline"
                            | "MetadataInvalid"
                            | "LibraryPreferencesInvalid"
                            | "FieldsLocked"
                            | "PasswordChangeRefused"
                            | "AuthBusy"
                    )
                ),
                "{document_id}: {body}"
            );
        }
    }

    #[sqlx::test(migrations = "./migrations")]
    async fn graphql_trusted_documents(pool: PgPool) {
        let documents: BTreeMap<String, String> =
            serde_json::from_str(include_str!("../../graphql-documents.json")).unwrap();
        assert!(!documents.is_empty());
        let fixture = reader_fixture(&pool).await;
        let ingestion = db::ingestion_pool_for(&pool).await;
        seed_structured_proposals(&ingestion, fixture.visible).await;
        for id in documents.keys() {
            let envelope = serde_json::from_value(json!({"id":id})).unwrap();
            assert_eq!(
                document(&envelope, ExecutionPolicy::Production, &documents).unwrap(),
                documents[id]
            );
            if documents[id].contains("mutations") || documents[id].starts_with("mutation ") {
                trusted_editing_document(&pool, id, &documents[id]).await;
                continue;
            }
            let request =
                json!({"id": id, "variables": reader_variables(&documents[id], &fixture)});
            let response = if documents[id].contains("emailVerified")
                || documents[id].contains("mailEnabled")
            {
                let (_, browser, _) = editing_browser(&pool, "trusted-account-email").await;
                browser.post("/api/graphql").json(&request).await
            } else {
                fixture
                    .server
                    .post("/api/graphql")
                    .add_header("authorization", fixture.admin.clone())
                    .json(&request)
                    .await
            };
            response.assert_status_ok();
            let body: serde_json::Value = response.json();
            assert_graph_ok(&body);
            if documents[id].starts_with("query VersionsTabQuery") {
                let values: BTreeMap<_, _> =
                    body["data"]["manifestation"]["versions"]["pending"]["edges"]
                        .as_array()
                        .unwrap()
                        .iter()
                        .map(|edge| {
                            let node = &edge["node"];
                            (node["fieldName"].as_str().unwrap(), &node["newValue"])
                        })
                        .collect();
                assert_eq!(
                    values["series"],
                    &json!({"__typename":"MetadataProposalSeries","name":"Imported series","position":2.5})
                );
                assert_eq!(
                    values["contributors.other"],
                    &json!({"__typename":"MetadataProposalContributors","contributors":[
                        {"name":"Imported contributor","code":"ill"},
                        {"name":"Uncredited role","code":null}
                    ]})
                );
            }
        }
        for request in [
            json!({"id":"unknown"}),
            json!({"query":"{ __typename }"}),
            json!({"id":documents.keys().next().unwrap(),"query":"{ __typename }"}),
        ] {
            let envelope = serde_json::from_value(request).unwrap();
            assert!(document(&envelope, ExecutionPolicy::Production, &documents).is_err());
        }
        for (policy, introspection_allowed) in [
            (ExecutionPolicy::Development, true),
            (ExecutionPolicy::Production, false),
        ] {
            let schema = schema_builder(policy)
                .data(test_support::test_state())
                .finish();
            let response = schema
                .execute("{ __schema { queryType { name } } __type(name: \"Viewer\") { name } }")
                .await;
            let data = serde_json::to_value(response.data).unwrap();
            if introspection_allowed {
                assert_eq!(data["__schema"]["queryType"]["name"], "Query");
                assert_eq!(data["__type"]["name"], "Viewer");
            } else {
                assert!(data["__schema"].is_null());
                assert!(data["__type"].is_null());
            }
            assert_eq!(schema.execute("{ __typename }").await.errors, []);
            assert_ne!(
                schema
                    .execute("query($show: Boolean!) { __typename @include(if: $show) }")
                    .await
                    .errors,
                []
            );
            assert_eq!(
                schema
                    .execute(format!(
                        "{{ {} }}",
                        (0..=complexity::LIMIT / 63_000)
                            .map(|i| format!("alias{i}: series(id: \"malformed\") {{ works(first: 50) {{ edges {{ node {{ manifestations(first: 20) {{ edges {{ node {{ ratings(first: 20) {{ edges {{ node {{ source }} }} }} }} }} }} }} }} }} }}"))
                            .collect::<Vec<_>>()
                            .join(" ")
                    ))
                    .await
                    .errors[0]
                    .message,
                "Query is too complex."
            );
            let depth_response = schema_builder(policy)
                .limit_depth(1)
                .finish()
                .execute("{ viewer { displayName } }")
                .await;
            assert_eq!(
                depth_response.errors[0].message,
                "Query is nested too deep."
            );
        }
    }

    fn reader_variables(document: &str, fixture: &ReaderFixture) -> serde_json::Value {
        let id = if document.contains("ShelfDetailPageQuery") || document.contains("fetch__Shelf(")
        {
            id::Shelf::encode(fixture.shelf_a)
        } else if document.contains("SeriesPageQuery") || document.contains("fetch__Series(") {
            id::Series::encode(fixture.series)
        } else if document.contains("fetch__Work(") {
            id::Work::encode(fixture.visible_work)
        } else {
            id::Manifestation::encode(fixture.visible)
        };
        let shelf_id = id::Shelf::encode(fixture.shelf_a);
        json!({
            "id": id.as_str(), "q": "Graph", "eligible": true, "sourceKey": "trusted-visit",
            "authorIds": [id::Author::encode(fixture.author).as_str()],
            "seriesIds": [id::Series::encode(fixture.series).as_str()],
            "shelfIds": [shelf_id.as_str()],
            "summaryEligible": true,
            "summaryShelfIds": [shelf_id.as_str()],
            "authors": true, "series": true, "genres": true, "moods": true, "tags": true
        })
    }

    struct ReaderFixture {
        server: TestServer,
        admin: String,
        child: String,
        other: String,
        admin_id: uuid::Uuid,
        child_id: uuid::Uuid,
        visible_work: uuid::Uuid,
        visible: uuid::Uuid,
        sibling: uuid::Uuid,
        hidden_work: uuid::Uuid,
        hidden: uuid::Uuid,
        child_shelf: uuid::Uuid,
        other_shelf: uuid::Uuid,
        shelf_a: uuid::Uuid,
        shelf_b: uuid::Uuid,
        series: uuid::Uuid,
        hidden_series: uuid::Uuid,
        author: uuid::Uuid,
        hidden_author: uuid::Uuid,
    }

    async fn reader_tags(pool: &PgPool, visible: uuid::Uuid, sibling: uuid::Uuid) {
        for name in ["alpha", "beta"] {
            let tag = sqlx::query_scalar!("INSERT INTO tags (name) VALUES ($1) RETURNING id", name)
                .fetch_one(pool)
                .await
                .unwrap();
            for book in [visible, sibling] {
                sqlx::query!(
                    "INSERT INTO manifestation_tags (manifestation_id, tag_id) VALUES ($1, $2)",
                    book,
                    tag
                )
                .execute(pool)
                .await
                .unwrap();
            }
        }
    }

    async fn reader_notes(
        pool: &PgPool,
        ingestion: &PgPool,
        visible: uuid::Uuid,
        admin_id: uuid::Uuid,
        child_id: uuid::Uuid,
        other_id: uuid::Uuid,
    ) {
        for (user, note) in [
            (admin_id, "Admin note"),
            (child_id, "Child note"),
            (other_id, "Other reader note"),
        ] {
            sqlx::query!(
                "INSERT INTO reading_state (user_id, manifestation_id, notes) VALUES ($1, $2, $3)",
                user,
                visible,
                note
            )
            .execute(pool)
            .await
            .unwrap();
        }
        sqlx::query!("INSERT INTO metadata_versions (manifestation_id, source, field_name, new_value, value_hash, match_type, status, confidence_score) VALUES ($1, 'openlibrary', 'description', to_jsonb('Unreviewed graph proposal'::text), decode('00000001', 'hex'), 'title', 'pending'::metadata_review_status, 0.5)", visible).execute(ingestion).await.unwrap();
    }

    async fn reader_fixture(pool: &PgPool) -> ReaderFixture {
        let (server, admin, admin_id) = server(pool).await;
        let app = db::app_pool_for(pool).await;
        let ingestion = db::ingestion_pool_for(pool).await;
        let (child_id, child) = db::create_child_user_and_basic_auth(&app, "graph-child").await;
        let (other_id, other) = db::create_adult_and_basic_auth(&app, "graph-other").await;
        let (visible_work, visible) =
            db::insert_work_and_manifestation(&ingestion, "graph-visible").await;
        let (_, sibling) = db::insert_work_and_manifestation(&ingestion, "graph-sibling").await;
        let (hidden_work, hidden) =
            db::insert_work_and_manifestation(&ingestion, "graph-hidden").await;
        sqlx::query!(
            "UPDATE manifestations SET work_id = $1 WHERE id = $2",
            visible_work,
            sibling
        )
        .execute(pool)
        .await
        .unwrap();
        for (work, title) in [
            (visible_work, "Visible Graph Book"),
            (hidden_work, "Hidden Graph Book"),
        ] {
            sqlx::query!(
                "UPDATE works SET title = $1, sort_title = lower($1) WHERE id = $2",
                title,
                work
            )
            .execute(pool)
            .await
            .unwrap();
        }
        for (book, pages, day) in [(visible, 10, 1), (sibling, 20, 2), (hidden, 20, 3)] {
            let created = format!("2026-01-{day:02}T00:00:00Z")
                .parse::<jiff::Timestamp>()
                .unwrap();
            sqlx::query!(
                "UPDATE manifestations SET pages = $1, created_at = $2 WHERE id = $3",
                pages,
                jiff_sqlx::Timestamp::from(created),
                book
            )
            .execute(pool)
            .await
            .unwrap();
        }
        let author =
            db::insert_contributor(pool, visible_work, "Visible Author", "author", 0).await;
        db::insert_contributor(pool, visible_work, "Second Author", "author", 1).await;
        let hidden_author =
            db::insert_contributor(pool, hidden_work, "Hidden Author", "author", 0).await;
        reader_tags(pool, visible, sibling).await;
        let child_shelf = db::create_shelf(&app, child_id, "Child graph shelf").await;
        db::add_to_shelf(&app, child_shelf, visible).await;
        let other_shelf = db::create_shelf(&app, other_id, "Other graph shelf").await;
        db::add_to_shelf(&app, other_shelf, hidden).await;
        let shelf_a = db::create_shelf(&app, admin_id, "Graph shelf A").await;
        let shelf_b = db::create_shelf(&app, admin_id, "Graph shelf B").await;
        for book in [visible, sibling] {
            db::add_to_shelf(&app, shelf_a, book).await;
        }
        db::add_to_shelf(&app, shelf_b, hidden).await;
        let series = sqlx::query_scalar!("INSERT INTO series (name, sort_name) VALUES ('Graph Series', 'graph series') RETURNING id").fetch_one(pool).await.unwrap();
        for (work, position) in [(visible_work, 2.0), (hidden_work, 1.0)] {
            sqlx::query!("INSERT INTO series_works (series_id, work_id, position) VALUES ($1, $2, $3::float8)", series, work, position).execute(pool).await.unwrap();
        }
        let hidden_series = sqlx::query_scalar!("INSERT INTO series (name, sort_name) VALUES ('Hidden Graph Series', 'hidden graph series') RETURNING id").fetch_one(pool).await.unwrap();
        sqlx::query!(
            "INSERT INTO series_works (series_id, work_id, position) VALUES ($1, $2, 1.0)",
            hidden_series,
            hidden_work
        )
        .execute(pool)
        .await
        .unwrap();
        reader_notes(pool, &ingestion, visible, admin_id, child_id, other_id).await;
        ReaderFixture {
            server,
            admin,
            child,
            other,
            admin_id,
            child_id,
            visible_work,
            visible,
            sibling,
            hidden_work,
            hidden,
            child_shelf,
            other_shelf,
            shelf_a,
            shelf_b,
            series,
            hidden_series,
            author,
            hidden_author,
        }
    }

    async fn reader_query(
        fixture: &ReaderFixture,
        auth: &str,
        query: &str,
        variables: serde_json::Value,
    ) -> serde_json::Value {
        let response = fixture
            .server
            .post("/api/graphql")
            .add_header("authorization", auth.to_owned())
            .json(&json!({"query": query, "variables": variables}))
            .await;
        response.assert_status_ok();
        response.json()
    }

    // Authorisation and private-data boundary for the concrete refetch roots.
    #[sqlx::test(migrations = "./migrations")]
    async fn graphql_fetchable_boundary(pool: PgPool) {
        let fixture = reader_fixture(&pool).await;
        let app = db::app_pool_for(&pool).await;
        let (_, child) = db::create_child_user_and_basic_auth(&app, "fetch-hidden").await;
        let schema = schema(ExecutionPolicy::Development);
        for (field, id) in [
            (
                "fetch__Manifestation",
                id::Manifestation::encode(fixture.hidden),
            ),
            ("fetch__Shelf", id::Shelf::encode(fixture.other_shelf)),
            ("fetch__Series", id::Series::encode(fixture.series)),
        ] {
            let query = format!("query($id: ID!) {{ {field}(id: $id) {{ id }} }}");
            let variables = json!({"id": id.as_str()});
            let denied = schema
                .execute(
                    async_graphql::Request::new(&query)
                        .variables(async_graphql::Variables::from_json(variables.clone()))
                        .data(CurrentUser::without_scopes_for_test(fixture.admin_id)),
                )
                .await;
            assert_eq!(denied.errors.len(), 1, "{denied:?}");
            assert_eq!(
                denied.errors[0].extensions.as_ref().unwrap().get("code"),
                Some(&async_graphql::Value::from("forbidden"))
            );
            let hidden = reader_query(&fixture, &child, &query, variables).await;
            assert!(hidden.get("errors").is_none(), "{hidden}");
            assert!(hidden["data"][field].is_null(), "{hidden}");
        }
    }

    // Private-data boundary; REV-REQ-0009 and REV-REQ-0059 retain caller visibility and shelf ownership.
    #[sqlx::test(migrations = "./migrations")]
    async fn graphql_reader_boundary(pool: PgPool) {
        let fixture = reader_fixture(&pool).await;
        let visible = id::Manifestation::encode(fixture.visible);
        let hidden = id::Manifestation::encode(fixture.hidden);
        let membership_query = "query($id: ID!) { manifestation(id: $id) { manualShelves(first: 100) { edges { node { id } } } } }";
        for (account, owned) in [
            (&fixture.admin, fixture.shelf_b),
            (&fixture.other, fixture.other_shelf),
        ] {
            let response =
                reader_query(&fixture, account, membership_query, json!({"id": hidden})).await;
            assert_graph_ok(&response);
            assert_eq!(
                response["data"]["manifestation"]["manualShelves"]["edges"],
                json!([{ "node": { "id": id::Shelf::encode(owned) } }])
            );
        }
        for private_field in [
            "manualShelves(first: 100) { edges { node { id } } }",
            "fileRecord { managedPath }",
        ] {
            let query =
                format!("query($id: ID!) {{ manifestation(id: $id) {{ {private_field} }} }}");
            let response =
                reader_query(&fixture, &fixture.child, &query, json!({"id": visible})).await;
            assert_eq!(response["errors"][0]["extensions"]["code"], "forbidden");
            assert!(response["data"]["manifestation"].is_null());
        }
        let response = reader_query(
            &fixture,
            &fixture.child,
            "{ books(first: 50) { edges { node { id } } } }",
            json!({}),
        )
        .await;
        assert!(response.get("errors").is_none(), "{response}");
        assert_eq!(
            response["data"]["books"]["edges"].as_array().unwrap().len(),
            1
        );
        assert_eq!(
            response["data"]["books"]["edges"][0]["node"]["id"],
            visible.as_str()
        );
        let query = "query($id: ID!) { manifestation(id: $id) { id metadata { title etag } readingState { notes etag } work { id authors(first: 5) { edges { node { name } role position } } } } }";
        let response = reader_query(
            &fixture,
            &fixture.child,
            query,
            json!({"id": visible.as_str()}),
        )
        .await;
        assert!(response.get("errors").is_none(), "{response}");
        assert_eq!(
            response["data"]["manifestation"]["readingState"]["notes"],
            "Child note"
        );
        assert!(!response.to_string().contains("Other reader note"));
        assert_eq!(
            response["data"]["manifestation"]["work"]["authors"]["edges"][0]["node"]["name"],
            "Visible Author"
        );
        let other = reader_query(
            &fixture,
            &fixture.other,
            query,
            json!({"id": visible.as_str()}),
        )
        .await;
        assert!(other.get("errors").is_none(), "{other}");
        assert_eq!(
            other["data"]["manifestation"]["readingState"]["notes"],
            "Other reader note"
        );
        for invalid in [
            "not-a-type-id".to_owned(),
            fixture.visible.to_string(),
            id::Shelf::encode(fixture.visible).to_string(),
            id::Manifestation::encode(fixture.hidden).to_string(),
            id::Manifestation::encode(uuid::Uuid::new_v4()).to_string(),
        ] {
            let response = reader_query(
                &fixture,
                &fixture.child,
                "query($id: ID!) { manifestation(id: $id) { id } node(id: $id) { id } }",
                json!({"id": invalid}),
            )
            .await;
            assert!(response.get("errors").is_none(), "{response}");
            assert!(response["data"]["manifestation"].is_null());
            assert!(response["data"]["node"].is_null());
        }
        let response = reader_query(&fixture, &fixture.child, "query($work: ID!, $shelf: ID!, $other: ID!, $caller: ID!) { work(id: $work) { id } shelf(id: $shelf) { id } other: node(id: $other) { id } caller: node(id: $caller) { id } }", json!({"work": id::Work::encode(fixture.hidden_work).as_str(), "shelf": id::Shelf::encode(fixture.other_shelf).as_str(), "other": id::User::encode(fixture.admin_id).as_str(), "caller": id::User::encode(fixture.child_id).as_str()})).await;
        assert!(response.get("errors").is_none(), "{response}");
        assert!(response["data"]["work"].is_null());
        assert!(response["data"]["shelf"].is_null());
        assert!(response["data"]["other"].is_null());
        assert_eq!(
            response["data"]["caller"]["id"],
            id::User::encode(fixture.child_id).as_str()
        );
        let response = reader_query(&fixture, &fixture.child, "query($work: ID!, $series: ID!, $shelf: ID!) { work(id: $work) { manifestations(first: 2) { edges { node { id } } } } series(id: $series) { works(first: 50) { edges { node { id manifestations(first: 2) { edges { node { id } } } } } } } shelf(id: $shelf) { items(first: 50) { edges { node { id } } } } }", json!({"work": id::Work::encode(fixture.visible_work).as_str(), "series": id::Series::encode(fixture.series).as_str(), "shelf": id::Shelf::encode(fixture.child_shelf).as_str()})).await;
        assert!(response.get("errors").is_none(), "{response}");
        assert_eq!(
            response["data"]["work"]["manifestations"]["edges"]
                .as_array()
                .unwrap()
                .len(),
            1
        );
        assert_eq!(
            response["data"]["series"]["works"]["edges"]
                .as_array()
                .unwrap()
                .len(),
            1
        );
        assert_eq!(
            response["data"]["shelf"]["items"]["edges"][0]["node"]["id"],
            visible.as_str()
        );
        for hidden in [
            id::Manifestation::encode(fixture.hidden),
            id::Manifestation::encode(fixture.sibling),
            id::Work::encode(fixture.hidden_work),
        ] {
            assert!(!response.to_string().contains(hidden.as_str()));
        }
        let response = reader_query(&fixture, &fixture.child, "query($authors: [ID!]!, $series: [ID!]!, $shelves: [ID!]!) { authorLabels(ids: $authors) { id name } seriesLabels(ids: $series) { id } shelfLabels(ids: $shelves) { id } search(q: \"Graph\") { manifestation { id } } authorSuggestions(q: \"Hidden\") { name } shelves(first: 50) { edges { node { id name } } } }", json!({"authors": [id::Author::encode(fixture.author).as_str(), id::Author::encode(fixture.hidden_author).as_str()], "series": [id::Series::encode(fixture.series).as_str(), id::Series::encode(fixture.hidden_series).as_str()], "shelves": [id::Shelf::encode(fixture.child_shelf).as_str(), id::Shelf::encode(fixture.other_shelf).as_str()]})).await;
        assert!(response.get("errors").is_none(), "{response}");
        assert_eq!(
            response["data"]["authorLabels"],
            json!([{"id": id::Author::encode(fixture.author).as_str(), "name": "Visible Author"}])
        );
        assert_eq!(
            response["data"]["seriesLabels"],
            json!([{"id": id::Series::encode(fixture.series).as_str()}])
        );
        assert_eq!(
            response["data"]["shelfLabels"],
            json!([{"id": id::Shelf::encode(fixture.child_shelf).as_str()}])
        );
        assert_eq!(response["data"]["search"].as_array().unwrap().len(), 1);
        assert_eq!(response["data"]["authorSuggestions"], json!([]));
        assert!(!response.to_string().contains("Other graph shelf"));
        let versions_query = "query($id: ID!) { manifestation(id: $id) { versions { pendingCount pendingFields { fieldName count } pending(first: 20) { edges { node { newValue { ... on MetadataProposalText { text } } } } } } } }";
        let adult_versions = reader_query(
            &fixture,
            &fixture.admin,
            versions_query,
            json!({"id": visible.as_str()}),
        )
        .await;
        assert!(adult_versions.get("errors").is_none(), "{adult_versions}");
        assert_eq!(
            adult_versions["data"]["manifestation"]["versions"]["pendingCount"],
            1
        );
        assert_eq!(
            adult_versions["data"]["manifestation"]["versions"]["pendingFields"],
            json!([{"fieldName": "description", "count": 1}])
        );
        assert_eq!(
            adult_versions["data"]["manifestation"]["versions"]["pending"]["edges"][0]["node"]["newValue"]
                ["text"],
            "Unreviewed graph proposal"
        );
        for (query, variables) in [
            (versions_query, json!({"id": visible.as_str()})),
            (
                "query($id: ID!) { node(id: $id) { ... on Manifestation { versions { pendingCount pendingFields { fieldName count } pending(first: 20) { edges { node { newValue { ... on MetadataProposalText { text } } } } } } } } }",
                json!({"id": visible.as_str()}),
            ),
            (
                "query($id: ID!) { work(id: $id) { manifestations(first: 2) { edges { node { versions { pendingCount pendingFields { fieldName count } pending(first: 20) { edges { node { newValue { ... on MetadataProposalText { text } } } } } } } } } } }",
                json!({"id": id::Work::encode(fixture.visible_work).as_str()}),
            ),
        ] {
            let response = reader_query(&fixture, &fixture.child, query, variables).await;
            assert!(response.get("errors").is_none(), "{response}");
            assert!(!response.to_string().contains("Unreviewed graph proposal"));
            assert!(response.to_string().contains("\"pendingCount\":0"));
            assert!(response.to_string().contains("\"pendingFields\":[]"));
            assert!(response.to_string().contains("\"edges\":[]"));
        }
    }

    async fn pending_cursor_identity(fixture: &ReaderFixture) {
        let query = "query($id: ID!, $after: String) { manifestation(id:$id) { versions { pending(first:1,after:$after) { edges { cursor node { id } } } } } }";
        let page = reader_query(
            fixture,
            &fixture.admin,
            query,
            json!({"id":id::Manifestation::encode(fixture.visible).as_str()}),
        )
        .await;
        assert!(page.get("errors").is_none(), "{page}");
        let cursor = page["data"]["manifestation"]["versions"]["pending"]["edges"][0]["cursor"]
            .as_str()
            .unwrap();
        let refused = reader_query(
            fixture,
            &fixture.admin,
            query,
            json!({"id":id::Manifestation::encode(fixture.sibling).as_str(),"after":cursor}),
        )
        .await;
        assert_eq!(refused["errors"][0]["extensions"]["code"], "invalid-cursor");
        let batched = reader_query(
            fixture,
            &fixture.admin,
            "query($good: ID!, $bad: ID!, $after: String!) { good: manifestation(id:$good) { versions { pending(first:1) { edges { node { id } } } } } bad: manifestation(id:$bad) { versions { pending(first:1,after:$after) { edges { node { id } } } } } }",
            json!({
                "good": id::Manifestation::encode(fixture.visible).as_str(),
                "bad": id::Manifestation::encode(fixture.sibling).as_str(),
                "after": cursor,
            }),
        )
        .await;
        assert_eq!(batched["errors"].as_array().unwrap().len(), 1, "{batched}");
        assert_eq!(
            batched["errors"][0]["extensions"]["code"], "invalid-cursor",
            "{batched}"
        );
        assert_eq!(
            batched["errors"][0]["path"],
            json!(["bad", "versions", "pending"]),
            "{batched}"
        );
        assert!(
            batched["data"]["bad"]["versions"]["pending"].is_null(),
            "{batched}"
        );
        assert_eq!(
            batched["data"]["good"]["versions"]["pending"]["edges"]
                .as_array()
                .unwrap()
                .len(),
            1,
            "{batched}"
        );
    }

    // REV-REQ-0088, REV-REQ-0092, REV-REQ-0093 and REV-REQ-0094 cover error codes, ranges, cursor identity and sort refusal; REV-REQ-0057 cross-API refusal.
    #[sqlx::test(migrations = "./migrations")]
    async fn graphql_cursor_contract(pool: PgPool) {
        let fixture = reader_fixture(&pool).await;
        let query = "query($first: Int!, $after: String, $filter: BooksFilter, $sort: [SortLevel!]) { books(first: $first, after: $after, filter: $filter, sort: $sort) { edges { cursor node { id pages createdAt } } pageInfo { hasNextPage hasPreviousPage startCursor endCursor } } }";
        let first = reader_query(&fixture, &fixture.admin, query, json!({"first": 1, "sort": [{"column": "CREATED_AT", "direction": "ASC"}], "filter": {"createdAtGte": "2026-01-01T00:00:00Z", "createdAtLt": "2026-01-04T00:00:00Z"}})).await;
        assert!(first.get("errors").is_none(), "{first}");
        let cursor = first["data"]["books"]["edges"][0]["cursor"]
            .as_str()
            .unwrap();
        assert_eq!(first["data"]["books"]["pageInfo"]["startCursor"], cursor);
        assert_eq!(first["data"]["books"]["pageInfo"]["endCursor"], cursor);
        let next = reader_query(&fixture, &fixture.admin, query, json!({"first": 1, "after": cursor, "sort": [{"column": "CREATED_AT", "direction": "ASC"}], "filter": {"createdAtGte": "2026-01-01T08:00:00+08:00", "createdAtLt": "2026-01-04T08:00:00+08:00"}})).await;
        assert!(next.get("errors").is_none(), "{next}");
        assert_eq!(
            next["data"]["books"]["edges"][0]["node"]["id"],
            id::Manifestation::encode(fixture.sibling).as_str()
        );
        assert_eq!(next["data"]["books"]["pageInfo"]["hasPreviousPage"], true);
        let rest = fixture
            .server
            .get(&format!("/api/v1/books?sort=created_at&created_at_gte=2026-01-01T00:00:00Z&created_at_lt=2026-01-04T00:00:00Z&cursor={cursor}"))
            .add_header("authorization", fixture.admin.clone())
            .await;
        assert_eq!(
            rest.status_code(),
            axum::http::StatusCode::UNPROCESSABLE_ENTITY
        );
        let refused = reader_query(&fixture, &fixture.admin, query, json!({"first": 1, "after": retag(cursor, "gm|", "m|"), "sort": [{"column": "CREATED_AT", "direction": "ASC"}], "filter": {"createdAtGte": "2026-01-01T00:00:00Z", "createdAtLt": "2026-01-04T00:00:00Z"}})).await;
        assert_eq!(
            refused["errors"][0]["extensions"]["code"], "invalid-cursor",
            "{refused}"
        );
        assert!(refused["data"]["books"].is_null());
        for filter in [
            json!({"pagesGte": 20, "pagesLte": 20}),
            json!({"pagesGte": 30, "pagesLte": 10}),
            json!({"createdAtGte": "2026-01-02T00:00:00Z", "createdAtLt": "2026-01-02T00:00:00Z"}),
            json!({"createdAtGte": "2026-01-03T00:00:00Z", "createdAtLt": "2026-01-01T00:00:00Z"}),
            json!({"createdAtGte": "2026-01-01T00:00:00Z", "createdAtLt": "2026-01-02T00:00:00Z"}),
        ] {
            let response = reader_query(
                &fixture,
                &fixture.admin,
                query,
                json!({"first": 50, "filter": filter}),
            )
            .await;
            assert!(response.get("errors").is_none(), "{response}");
            let expected = if filter.get("pagesGte") == Some(&json!(20)) {
                2
            } else {
                usize::from(
                    filter.get("createdAtLt") == Some(&json!("2026-01-02T00:00:00Z"))
                        && filter.get("createdAtGte") == Some(&json!("2026-01-01T00:00:00Z")),
                )
            };
            assert_eq!(
                response["data"]["books"]["edges"].as_array().unwrap().len(),
                expected
            );
        }
        for variables in [
            json!({"first": 50, "after": cursor, "sort": [{"column": "TITLE", "direction": "ASC"}]}),
            json!({"first": 50, "after": cursor, "sort": [{"column": "CREATED_AT", "direction": "DESC"}]}),
            json!({"first": 50, "after": cursor, "sort": [{"column": "CREATED_AT", "direction": "ASC"}], "filter": {"createdAtGte": "2026-01-01T00:00:01Z", "createdAtLt": "2026-01-04T00:00:00Z"}}),
            json!({"first": 50, "after": cursor, "sort": [{"column": "CREATED_AT", "direction": "ASC"}], "filter": {"createdAtGte": "2026-01-01T00:00:00Z", "createdAtLt": "2026-01-05T00:00:00Z"}}),
        ] {
            let response = reader_query(&fixture, &fixture.admin, query, variables).await;
            assert_eq!(
                response["errors"][0]["extensions"]["code"], "invalid-cursor",
                "{response}"
            );
            assert!(response["data"]["books"].is_null());
        }
        for variables in [
            json!({"first": 50, "sort": [{"column": "Title", "direction": "ASC"}]}),
            json!({"first": 50, "sort": [{"column": "TITLE", "direction": "ASC"}, {"column": "TITLE", "direction": "DESC"}]}),
            json!({"first": 50, "sort": [{"column": "TITLE", "direction": "ASC"}, {"column": "AUTHOR", "direction": "ASC"}, {"column": "PAGES", "direction": "ASC"}, {"column": "CREATED_AT", "direction": "ASC"}]}),
        ] {
            let response = reader_query(&fixture, &fixture.admin, query, variables).await;
            assert_eq!(
                response["errors"][0]["extensions"]["code"], "validation",
                "{response}"
            );
            assert!(response["data"]["books"].is_null());
        }
        let ordered = reader_query(&fixture, &fixture.admin, query, json!({"first": 1, "sort": [{"column": "TITLE", "direction": "ASC"}, {"column": "CREATED_AT", "direction": "ASC"}]})).await;
        assert!(ordered.get("errors").is_none(), "{ordered}");
        let ordered_cursor = ordered["data"]["books"]["edges"][0]["cursor"]
            .as_str()
            .unwrap();
        let refused = reader_query(&fixture, &fixture.admin, query, json!({"first": 50, "after": ordered_cursor, "sort": [{"column": "CREATED_AT", "direction": "ASC"}, {"column": "TITLE", "direction": "ASC"}]})).await;
        assert_eq!(
            refused["errors"][0]["extensions"]["code"], "invalid-cursor",
            "{refused}"
        );
        let refused = reader_query(
            &fixture,
            &fixture.admin,
            "query($after: String!) { shelves(first: 50, after: $after) { edges { node { id } } } }",
            json!({"after": cursor}),
        )
        .await;
        assert_eq!(
            refused["errors"][0]["extensions"]["code"], "invalid-cursor",
            "{refused}"
        );
        let tagged = reader_query(
            &fixture,
            &fixture.admin,
            query,
            json!({"first": 1, "filter": {"tagAny": ["alpha", "beta"]}}),
        )
        .await;
        assert!(tagged.get("errors").is_none(), "{tagged}");
        let tagged_cursor = tagged["data"]["books"]["edges"][0]["cursor"]
            .as_str()
            .unwrap();
        let reordered = reader_query(
            &fixture,
            &fixture.admin,
            query,
            json!({"first": 50, "after": tagged_cursor, "filter": {"tagAny": ["beta", "alpha"]}}),
        )
        .await;
        assert!(reordered.get("errors").is_none(), "{reordered}");
        assert_eq!(
            reordered["data"]["books"]["edges"]
                .as_array()
                .unwrap()
                .len(),
            1
        );
        for (field, parent_a, parent_b) in [
            (
                "work",
                id::Work::encode(fixture.visible_work),
                id::Work::encode(fixture.hidden_work),
            ),
            (
                "shelf",
                id::Shelf::encode(fixture.shelf_a),
                id::Shelf::encode(fixture.shelf_b),
            ),
        ] {
            let relation = if field == "work" {
                "manifestations"
            } else {
                "items"
            };
            let nested_query = format!(
                "query($id: ID!, $after: String) {{ {field}(id: $id) {{ {relation}(first: 1, after: $after) {{ edges {{ cursor node {{ id }} }} }} }} }}"
            );
            let page = reader_query(
                &fixture,
                &fixture.admin,
                &nested_query,
                json!({"id": parent_a.as_str()}),
            )
            .await;
            assert!(page.get("errors").is_none(), "{page}");
            let nested_cursor = page["data"][field][relation]["edges"][0]["cursor"]
                .as_str()
                .unwrap();
            for response in [
                reader_query(
                    &fixture,
                    &fixture.admin,
                    &nested_query,
                    json!({"id": parent_b.as_str(), "after": nested_cursor}),
                )
                .await,
                reader_query(
                    &fixture,
                    &fixture.admin,
                    query,
                    json!({"first": 50, "after": nested_cursor}),
                )
                .await,
            ] {
                assert_eq!(
                    response["errors"][0]["extensions"]["code"], "invalid-cursor",
                    "{response}"
                );
            }
            let batched = reader_query(
                &fixture,
                &fixture.admin,
                &format!(
                    "query($good: ID!, $bad: ID!, $after: String!) {{ good: {field}(id: $good) {{ {relation}(first: 1) {{ edges {{ node {{ id }} }} }} }} bad: {field}(id: $bad) {{ {relation}(first: 1, after: $after) {{ edges {{ node {{ id }} }} }} }} }}"
                ),
                json!({"good": parent_a.as_str(), "bad": parent_b.as_str(), "after": nested_cursor}),
            )
            .await;
            assert_eq!(batched["errors"].as_array().unwrap().len(), 1, "{batched}");
            assert_eq!(
                batched["errors"][0]["extensions"]["code"], "invalid-cursor",
                "{batched}"
            );
            assert_eq!(
                batched["errors"][0]["path"],
                json!(["bad", relation]),
                "{batched}"
            );
            assert!(batched["data"]["bad"].is_null(), "{batched}");
            assert_eq!(
                batched["data"]["good"][relation]["edges"]
                    .as_array()
                    .unwrap()
                    .len(),
                1,
                "{batched}"
            );
        }
        let visible = id::Manifestation::encode(fixture.visible);
        let author_page = "query($id: ID!, $after: String) { manifestation(id: $id) { metadata { etag authors(first: 1, after: $after) { edges { cursor } pageInfo { hasPreviousPage } } } } }";
        let minted =
            reader_query(&fixture, &fixture.admin, author_page, json!({"id":visible})).await;
        assert_graph_ok(&minted);
        let metadata = &minted["data"]["manifestation"]["metadata"];
        let author_cursor = metadata["authors"]["edges"][0]["cursor"].as_str().unwrap();
        let continuation = reader_query(
            &fixture,
            &fixture.admin,
            author_page,
            json!({"id":visible,"after":author_cursor}),
        )
        .await;
        assert_graph_ok(&continuation);
        assert_eq!(
            continuation["data"]["manifestation"]["metadata"]["authors"]["pageInfo"]["hasPreviousPage"],
            true
        );
        let updated = reader_query(
            &fixture,
            &fixture.admin,
            TITLE_SAVE,
            json!({"id":visible,"baseline":metadata["etag"],"patch":{"title":"New revision"}}),
        )
        .await;
        assert_graph_result(&updated, "updateMetadata", "MetadataSaved");
        let snapshot_batched = reader_query(
            &fixture,
            &fixture.admin,
            "query($good: ID!, $bad: ID!, $after: String!) { good: manifestation(id: $good) { metadata { title authors(first: 1) { edges { node { name } } } } } bad: manifestation(id: $bad) { metadata { title authors(first: 1, after: $after) { edges { node { name } } } } } }",
            json!({
                "good": id::Manifestation::encode(fixture.sibling).as_str(),
                "bad": id::Manifestation::encode(fixture.visible).as_str(),
                "after": author_cursor,
            }),
        )
        .await;
        assert_eq!(
            snapshot_batched["errors"].as_array().unwrap().len(),
            1,
            "{snapshot_batched}"
        );
        assert_eq!(
            snapshot_batched["errors"][0]["extensions"]["code"], "invalid-cursor",
            "{snapshot_batched}"
        );
        assert_eq!(
            snapshot_batched["errors"][0]["path"],
            json!(["bad", "metadata", "authors"]),
            "{snapshot_batched}"
        );
        assert!(
            snapshot_batched["data"]["bad"]["metadata"]["authors"].is_null(),
            "{snapshot_batched}"
        );
        assert_eq!(
            snapshot_batched["data"]["good"]["metadata"]["authors"]["edges"]
                .as_array()
                .unwrap()
                .len(),
            1,
            "{snapshot_batched}"
        );
        pending_cursor_identity(&fixture).await;
        let shelf_page = reader_query(
            &fixture,
            &fixture.admin,
            "{ shelves(first: 1) { edges { cursor } } }",
            json!({}),
        )
        .await;
        assert!(shelf_page.get("errors").is_none(), "{shelf_page}");
        let shelf_cursor = shelf_page["data"]["shelves"]["edges"][0]["cursor"]
            .as_str()
            .unwrap();
        let refused = reader_query(
            &fixture,
            &fixture.admin,
            query,
            json!({"first": 50, "after": shelf_cursor}),
        )
        .await;
        assert_eq!(
            refused["errors"][0]["extensions"]["code"], "invalid-cursor",
            "{refused}"
        );
        let shelves =
            "query($after: String!) { shelves(first: 50, after: $after) { edges { cursor } } }";
        let own = reader_query(
            &fixture,
            &fixture.admin,
            shelves,
            json!({"after": shelf_cursor}),
        )
        .await;
        assert!(own.get("errors").is_none(), "{own}");
        let refused = reader_query(
            &fixture,
            &fixture.admin,
            shelves,
            json!({"after": retag(shelf_cursor, "gsh|", "sh|")}),
        )
        .await;
        assert_eq!(
            refused["errors"][0]["extensions"]["code"], "invalid-cursor",
            "{refused}"
        );
        let rest = fixture
            .server
            .get(&format!("/api/v1/shelves?cursor={shelf_cursor}"))
            .add_header("authorization", fixture.admin.clone())
            .await;
        assert_eq!(
            rest.status_code(),
            axum::http::StatusCode::UNPROCESSABLE_ENTITY
        );
    }

    async fn seed_boundary_reading_fixture(pool: &PgPool, fixture: &ReaderFixture) {
        let other_id = sqlx::query_scalar!(
            "SELECT user_id FROM shelves WHERE id = $1",
            fixture.other_shelf
        )
        .fetch_one(pool)
        .await
        .unwrap();

        sqlx::query!(
            "INSERT INTO reading_state (user_id, manifestation_id, status, rating) \
             VALUES ($1, $2, 'reading'::reading_status, 4), \
                    ($1, $3, 'finished'::reading_status, 5), \
                    ($4, $2, 'finished'::reading_status, 3)",
            fixture.admin_id,
            fixture.sibling,
            fixture.hidden,
            other_id
        )
        .execute(pool)
        .await
        .unwrap();
    }

    #[sqlx::test(migrations = "./migrations")]
    async fn graphql_library_summary_and_facets_boundaries(pool: PgPool) {
        let fixture = reader_fixture(&pool).await;
        seed_boundary_reading_fixture(&pool, &fixture).await;

        let summary_query = "query($shelfIds: [ID!]!) { librarySummary(shelfIds: $shelfIds) { totalCount readingStates { wantToRead reading onHold finished abandoned unread } needsAttention { toReview } } }";
        let facets_query = "query($filter: BooksFilter) { libraryFacets(filter: $filter) { matchingCount shelves { shelfId count } } }";
        let books_query = "query($filter: BooksFilter) { books(first: 50, filter: $filter) { edges { node { id } } } }";

        // Child withholding boundary: pending proposal exists on `visible` (from reader_notes),
        // yet child observes toReview = 0, needsReview = true -> 0 rows, needsReview = false -> 1 row.
        let child_summary = reader_query(
            &fixture,
            &fixture.child,
            summary_query,
            json!({"shelfIds": []}),
        )
        .await;
        assert_graph_ok(&child_summary);
        assert_eq!(child_summary["data"]["librarySummary"]["totalCount"], 1);
        assert_eq!(
            child_summary["data"]["librarySummary"]["needsAttention"]["toReview"],
            0
        );

        let child_review_true = reader_query(
            &fixture,
            &fixture.child,
            books_query,
            json!({"filter": {"needsReview": true}}),
        )
        .await;
        assert_graph_ok(&child_review_true);
        assert_eq!(
            child_review_true["data"]["books"]["edges"]
                .as_array()
                .unwrap()
                .len(),
            0
        );

        let child_review_false = reader_query(
            &fixture,
            &fixture.child,
            books_query,
            json!({"filter": {"needsReview": false}}),
        )
        .await;
        assert_graph_ok(&child_review_false);
        assert_eq!(
            child_review_false["data"]["books"]["edges"]
                .as_array()
                .unwrap()
                .len(),
            1
        );

        let child_facets = reader_query(
            &fixture,
            &fixture.child,
            facets_query,
            json!({"filter": {"needsReview": true}}),
        )
        .await;
        assert_graph_ok(&child_facets);
        assert_eq!(child_facets["data"]["libraryFacets"]["matchingCount"], 0);

        // Shelf ownership boundary (REV-REQ-0059): foreign shelf probes yield zero counts
        // and shelf facets list only caller-owned shelves.
        let foreign_shelf = id::Shelf::encode(fixture.other_shelf);
        let shelf_a = id::Shelf::encode(fixture.shelf_a);
        let shelf_b = id::Shelf::encode(fixture.shelf_b);

        for shelf_ids in [
            json!([foreign_shelf.as_str()]),
            json!([shelf_a.as_str(), foreign_shelf.as_str()]),
        ] {
            let probe = reader_query(
                &fixture,
                &fixture.admin,
                summary_query,
                json!({"shelfIds": shelf_ids}),
            )
            .await;
            assert_graph_ok(&probe);
            assert_eq!(probe["data"]["librarySummary"]["totalCount"], 0);
            assert_eq!(
                probe["data"]["librarySummary"]["needsAttention"]["toReview"],
                0
            );
        }

        let facets = reader_query(
            &fixture,
            &fixture.admin,
            facets_query,
            json!({"filter": {"statusAny": ["READING"], "shelfAny": [shelf_a.as_str()]}}),
        )
        .await;
        assert_graph_ok(&facets);
        assert_eq!(
            facets["data"]["libraryFacets"]["shelves"],
            json!([
                {"shelfId": shelf_a.as_str(), "count": 1},
                {"shelfId": shelf_b.as_str(), "count": 0}
            ])
        );

        // Reading-state privacy boundary: each caller sees only their own reading_state rows.
        let admin_union = reader_query(
            &fixture,
            &fixture.admin,
            summary_query,
            json!({"shelfIds": [shelf_a.as_str(), shelf_b.as_str()]}),
        )
        .await;
        assert_graph_ok(&admin_union);
        assert_eq!(
            admin_union["data"]["librarySummary"],
            json!({
                "totalCount": 3,
                "readingStates": {"wantToRead": 0, "reading": 1, "onHold": 0, "finished": 1, "abandoned": 0, "unread": 1},
                "needsAttention": {"toReview": 1}
            })
        );

        let other_summary = reader_query(
            &fixture,
            &fixture.other,
            summary_query,
            json!({"shelfIds": []}),
        )
        .await;
        assert_graph_ok(&other_summary);
        assert_eq!(
            other_summary["data"]["librarySummary"]["readingStates"],
            json!({"wantToRead": 0, "reading": 0, "onHold": 0, "finished": 1, "abandoned": 0, "unread": 2})
        );
    }

    async fn walk_all_pages(fixture: &ReaderFixture, sort: serde_json::Value) -> Vec<String> {
        let query = "query($first: Int!, $after: String, $sort: [SortLevel!]) { books(first: $first, after: $after, sort: $sort) { edges { cursor node { id } } pageInfo { hasNextPage hasPreviousPage endCursor } } }";
        let full = reader_query(
            fixture,
            &fixture.admin,
            query,
            json!({"first": 50, "sort": sort}),
        )
        .await;
        assert_graph_ok(&full);
        let full_ids: Vec<String> = full["data"]["books"]["edges"]
            .as_array()
            .unwrap()
            .iter()
            .map(|edge| edge["node"]["id"].as_str().unwrap().to_owned())
            .collect();

        let mut walked = Vec::new();
        let mut after: Option<String> = None;
        loop {
            let page = reader_query(
                fixture,
                &fixture.admin,
                query,
                json!({"first": 1, "after": after, "sort": sort}),
            )
            .await;
            assert_graph_ok(&page);
            let info = &page["data"]["books"]["pageInfo"];
            assert_eq!(info["hasPreviousPage"], !walked.is_empty());
            let edges = page["data"]["books"]["edges"].as_array().unwrap();
            assert_eq!(edges.len(), 1);
            walked.push(edges[0]["node"]["id"].as_str().unwrap().to_owned());
            if info["hasNextPage"] != true {
                break;
            }
            after = Some(info["endCursor"].as_str().unwrap().to_owned());
        }
        assert_eq!(walked, full_ids, "sort {sort} drifted across page walk");
        walked
    }

    #[sqlx::test(migrations = "./migrations")]
    async fn graphql_books_page_walk_ordering(pool: PgPool) {
        let fixture = reader_fixture(&pool).await;
        let ingestion = db::ingestion_pool_for(&pool).await;
        let (work_null, book_null) =
            db::insert_work_and_manifestation(&ingestion, "graph-sort-null").await;
        let (work_frac, book_frac) =
            db::insert_work_and_manifestation(&ingestion, "graph-sort-frac").await;
        let (work_unnumbered, book_unnumbered) =
            db::insert_work_and_manifestation(&ingestion, "graph-sort-unnumbered").await;

        sqlx::query!(
            "UPDATE works SET subtitle = 'Alpha Sub' WHERE id = $1",
            fixture.visible_work
        )
        .execute(&pool)
        .await
        .unwrap();
        sqlx::query!(
            "UPDATE works SET subtitle = 'Zeta Sub' WHERE id = $1",
            fixture.hidden_work
        )
        .execute(&pool)
        .await
        .unwrap();
        sqlx::query!(
            "UPDATE works SET subtitle = NULL WHERE id IN ($1, $2, $3)",
            work_null,
            work_frac,
            work_unnumbered
        )
        .execute(&pool)
        .await
        .unwrap();

        sqlx::query!(
            "UPDATE manifestations SET isbn_13 = '9780000000001' WHERE id = $1",
            fixture.visible
        )
        .execute(&pool)
        .await
        .unwrap();
        sqlx::query!(
            "UPDATE manifestations SET isbn_13 = '9780000000009' WHERE id = $1",
            fixture.hidden
        )
        .execute(&pool)
        .await
        .unwrap();

        sqlx::query!(
            "DELETE FROM series_works WHERE series_id = $1 AND work_id = $2",
            fixture.series,
            fixture.hidden_work
        )
        .execute(&pool)
        .await
        .unwrap();
        sqlx::query!(
            "INSERT INTO series_works (series_id, work_id, position) \
             VALUES ($1, $2, 0.5::float8), ($1, $3, NULL)",
            fixture.series,
            work_frac,
            work_unnumbered
        )
        .execute(&pool)
        .await
        .unwrap();

        sqlx::query!(
            "INSERT INTO reading_state (user_id, manifestation_id, status, rating) \
             VALUES ($1, $2, 'want_to_read'::reading_status, 2), \
                    ($1, $3, 'reading'::reading_status, 5), \
                    ($1, $4, 'finished'::reading_status, 5) \
             ON CONFLICT (user_id, manifestation_id) \
             DO UPDATE SET status = EXCLUDED.status, rating = EXCLUDED.rating",
            fixture.admin_id,
            fixture.visible,
            fixture.sibling,
            fixture.hidden
        )
        .execute(&pool)
        .await
        .unwrap();

        let frac_id = id::Manifestation::encode(book_frac);
        let unnumbered_id = id::Manifestation::encode(book_unnumbered);
        let null_id = id::Manifestation::encode(book_null);
        let visible_id = id::Manifestation::encode(fixture.visible);
        let sibling_id = id::Manifestation::encode(fixture.sibling);
        let hidden_id = id::Manifestation::encode(fixture.hidden);

        for (column, missing_ids) in [
            (
                "SUBTITLE",
                vec![null_id.as_str(), frac_id.as_str(), unnumbered_id.as_str()],
            ),
            ("SERIES", vec![null_id.as_str()]),
            (
                "ISBN_13",
                vec![
                    sibling_id.as_str(),
                    null_id.as_str(),
                    frac_id.as_str(),
                    unnumbered_id.as_str(),
                ],
            ),
            (
                "STATUS",
                vec![null_id.as_str(), frac_id.as_str(), unnumbered_id.as_str()],
            ),
            (
                "RATING",
                vec![null_id.as_str(), frac_id.as_str(), unnumbered_id.as_str()],
            ),
        ] {
            let asc =
                walk_all_pages(&fixture, json!([{"column": column, "direction": "ASC"}])).await;
            let desc =
                walk_all_pages(&fixture, json!([{"column": column, "direction": "DESC"}])).await;
            assert_eq!(asc.len(), 6);
            assert_eq!(desc.len(), 6);
            let tail_start = 6 - missing_ids.len();
            let expected_missing: std::collections::BTreeSet<&str> =
                missing_ids.into_iter().collect();
            let asc_tail: std::collections::BTreeSet<&str> =
                asc[tail_start..].iter().map(String::as_str).collect();
            let desc_tail: std::collections::BTreeSet<&str> =
                desc[tail_start..].iter().map(String::as_str).collect();
            assert_eq!(
                asc_tail, expected_missing,
                "{column} ASC must place every missing-value book last: {asc:?}"
            );
            assert_eq!(
                desc_tail, expected_missing,
                "{column} DESC must place every missing-value book last: {desc:?}"
            );
        }

        let series_asc =
            walk_all_pages(&fixture, json!([{"column": "SERIES", "direction": "ASC"}])).await;
        let series_desc =
            walk_all_pages(&fixture, json!([{"column": "SERIES", "direction": "DESC"}])).await;
        assert_eq!(
            series_asc,
            vec![
                frac_id.to_string(),
                visible_id.to_string(),
                sibling_id.to_string(),
                unnumbered_id.to_string(),
                hidden_id.to_string(),
                null_id.to_string(),
            ]
        );
        assert_eq!(
            series_desc,
            vec![
                hidden_id.to_string(),
                sibling_id.to_string(),
                visible_id.to_string(),
                frac_id.to_string(),
                unnumbered_id.to_string(),
                null_id.to_string(),
            ]
        );
    }

    fn retag(cursor: &str, from: &str, to: &str) -> String {
        use base64ct::{Base64UrlUnpadded, Encoding};
        let decoded = String::from_utf8(Base64UrlUnpadded::decode_vec(cursor).unwrap()).unwrap();
        let body = decoded.strip_prefix(from).unwrap();
        Base64UrlUnpadded::encode_string(format!("{to}{body}").as_bytes())
    }

    #[sqlx::test(migrations = "./migrations")]
    async fn graphql_metadata_batch_refusal_writes_nothing(pool: PgPool) {
        let (_, server, csrf) = editing_browser(&pool, "batch-refusal").await;
        let ing = db::ingestion_pool_for(&pool).await;
        let (_, edition) = db::insert_work_and_manifestation(&ing, "batch-refusal").await;
        let edition_id = id::Manifestation::encode(edition);

        let subjects_v = sqlx::query_scalar!(
            "INSERT INTO metadata_versions \
             (manifestation_id, source, field_name, new_value, value_hash, match_type, status, confidence_score) \
             VALUES ($1, 'openlibrary', 'subjects', $2, decode('00000001', 'hex'), 'isbn', 'pending'::metadata_review_status, 0.9) \
             RETURNING id",
            edition,
            json!(["Speculative", "Desert"]),
        )
        .fetch_one(&ing)
        .await
        .unwrap();
        let pages_v = sqlx::query_scalar!(
            "INSERT INTO metadata_versions \
             (manifestation_id, source, field_name, new_value, value_hash, match_type, status, confidence_score) \
             VALUES ($1, 'openlibrary', 'pages', $2, decode('00000002', 'hex'), 'isbn', 'pending'::metadata_review_status, 0.9) \
             RETURNING id",
            edition,
            json!(412),
        )
        .fetch_one(&ing)
        .await
        .unwrap();

        let lock_res = browser_graph(
            &server,
            &csrf,
            "mutation($id:ID!) { lockMetadataField(input:{id:$id,fieldName:\"tags\"}) { __typename } }",
            json!({"id": edition_id}),
        )
        .await;
        assert_graph_result(&lock_res, "lockMetadataField", "MetadataFieldLockAdded");

        let writeback_before = sqlx::query_scalar!(
            "SELECT count(*) AS \"count!\" FROM writeback_jobs WHERE manifestation_id = $1",
            edition,
        )
        .fetch_one(&pool)
        .await
        .unwrap();

        let accept_mutation = "mutation($id:ID!,$versionIds:[ID!]!) { \
            acceptMetadataVersions(input:{id:$id,versionIds:$versionIds}) { \
                __typename \
                ... on FieldsLocked { message fields } \
                ... on MetadataInvalid { message fieldErrors { field message } } \
            } \
        }";

        let locked_res = browser_graph(
            &server,
            &csrf,
            accept_mutation,
            json!({
                "id": edition_id,
                "versionIds": [
                    id::MetadataVersion::encode(subjects_v),
                    id::MetadataVersion::encode(pages_v),
                ]
            }),
        )
        .await;
        assert_graph_result(&locked_res, "acceptMetadataVersions", "FieldsLocked");
        assert_eq!(
            locked_res["data"]["acceptMetadataVersions"]["fields"],
            json!(["tags"])
        );

        let tag_count = sqlx::query_scalar!(
            "SELECT count(*) AS \"count!\" FROM manifestation_tags WHERE manifestation_id = $1",
            edition,
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(tag_count, 0);
        let edition_pages = sqlx::query!(
            "SELECT pages, pages_version_id FROM manifestations WHERE id = $1",
            edition,
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(edition_pages.pages, None);
        assert_eq!(edition_pages.pages_version_id, None);
        let statuses: Vec<String> = sqlx::query_scalar!(
            "SELECT status::text AS \"status!\" FROM metadata_versions WHERE id = ANY($1) ORDER BY id",
            &[subjects_v, pages_v],
        )
        .fetch_all(&pool)
        .await
        .unwrap();
        assert_eq!(statuses, vec!["pending", "pending"]);
        let writeback_after_lock = sqlx::query_scalar!(
            "SELECT count(*) AS \"count!\" FROM writeback_jobs WHERE manifestation_id = $1",
            edition,
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(writeback_after_lock, writeback_before);

        let unlock_res = browser_graph(
            &server,
            &csrf,
            "mutation($id:ID!) { unlockMetadataField(input:{id:$id,fieldName:\"tags\"}) { __typename } }",
            json!({"id": edition_id}),
        )
        .await;
        assert_graph_result(
            &unlock_res,
            "unlockMetadataField",
            "MetadataFieldLockRemoved",
        );

        let too_many_terms: Vec<String> = (0..51).map(|i| format!("term-{i:02}")).collect();
        let subjects_51_v = sqlx::query_scalar!(
            "INSERT INTO metadata_versions \
             (manifestation_id, source, field_name, new_value, value_hash, match_type, status, confidence_score) \
             VALUES ($1, 'googlebooks', 'subjects', $2, decode('00000003', 'hex'), 'isbn', 'pending'::metadata_review_status, 0.9) \
             RETURNING id",
            edition,
            serde_json::to_value(too_many_terms).unwrap(),
        )
        .fetch_one(&ing)
        .await
        .unwrap();

        let invalid_res = browser_graph(
            &server,
            &csrf,
            accept_mutation,
            json!({
                "id": edition_id,
                "versionIds": [
                    id::MetadataVersion::encode(pages_v),
                    id::MetadataVersion::encode(subjects_51_v),
                ]
            }),
        )
        .await;
        assert_graph_result(&invalid_res, "acceptMetadataVersions", "MetadataInvalid");
        let field_errors = invalid_res["data"]["acceptMetadataVersions"]["fieldErrors"]
            .as_array()
            .unwrap();
        assert!(
            field_errors.iter().any(|err| err["field"] == "subjects"),
            "{invalid_res}"
        );

        let tag_count_after = sqlx::query_scalar!(
            "SELECT count(*) AS \"count!\" FROM manifestation_tags WHERE manifestation_id = $1",
            edition,
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(tag_count_after, 0);
        let pages_after = sqlx::query!(
            "SELECT pages, pages_version_id FROM manifestations WHERE id = $1",
            edition,
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(pages_after.pages, None);
        assert_eq!(pages_after.pages_version_id, None);
        let statuses_after: Vec<String> = sqlx::query_scalar!(
            "SELECT status::text AS \"status!\" FROM metadata_versions WHERE id = ANY($1) ORDER BY id",
            &[pages_v, subjects_51_v],
        )
        .fetch_all(&pool)
        .await
        .unwrap();
        assert_eq!(statuses_after, vec!["pending", "pending"]);
        let writeback_after_invalid = sqlx::query_scalar!(
            "SELECT count(*) AS \"count!\" FROM writeback_jobs WHERE manifestation_id = $1",
            edition,
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(writeback_after_invalid, writeback_before);
    }

    #[sqlx::test(migrations = "./migrations")]
    async fn graphql_metadata_batch_undo_restores_previous_values(pool: PgPool) {
        let (_, server, csrf) = editing_browser(&pool, "batch-undo").await;
        let ing = db::ingestion_pool_for(&pool).await;
        let (work, edition) = db::insert_work_and_manifestation(&ing, "batch-undo").await;
        let edition_id = id::Manifestation::encode(edition);

        let prev_pub_v = sqlx::query_scalar!(
            "INSERT INTO metadata_versions \
             (manifestation_id, source, field_name, new_value, value_hash, match_type, status, confidence_score) \
             VALUES ($1, 'openlibrary', 'publisher', to_jsonb('Original Press'::text), decode('00000010', 'hex'), 'isbn', 'pending'::metadata_review_status, 0.9) \
             RETURNING id",
            edition,
        )
        .fetch_one(&ing)
        .await
        .unwrap();

        let seed_accept = browser_graph(
            &server,
            &csrf,
            "mutation($id:ID!,$versionId:ID!) { acceptMetadataVersion(input:{id:$id,versionId:$versionId}) { __typename } }",
            json!({"id": edition_id, "versionId": id::MetadataVersion::encode(prev_pub_v)}),
        )
        .await;
        assert_graph_result(
            &seed_accept,
            "acceptMetadataVersion",
            "MetadataVersionAccepted",
        );

        let new_pub_v = sqlx::query_scalar!(
            "INSERT INTO metadata_versions \
             (manifestation_id, source, field_name, new_value, value_hash, match_type, status, confidence_score) \
             VALUES ($1, 'googlebooks', 'publisher', to_jsonb('Updated Press'::text), decode('00000011', 'hex'), 'isbn', 'pending'::metadata_review_status, 0.9) \
             RETURNING id",
            edition,
        )
        .fetch_one(&ing)
        .await
        .unwrap();
        let new_sub_v = sqlx::query_scalar!(
            "INSERT INTO metadata_versions \
             (manifestation_id, source, field_name, new_value, value_hash, match_type, status, confidence_score) \
             VALUES ($1, 'googlebooks', 'subtitle', to_jsonb('New Subtitle'::text), decode('00000012', 'hex'), 'isbn', 'pending'::metadata_review_status, 0.9) \
             RETURNING id",
            edition,
        )
        .fetch_one(&ing)
        .await
        .unwrap();

        let batch_accept = browser_graph(
            &server,
            &csrf,
            "mutation($id:ID!,$versionIds:[ID!]!) { acceptMetadataVersions(input:{id:$id,versionIds:$versionIds}) { __typename } }",
            json!({
                "id": edition_id,
                "versionIds": [
                    id::MetadataVersion::encode(new_pub_v),
                    id::MetadataVersion::encode(new_sub_v),
                ]
            }),
        )
        .await;
        assert_graph_result(
            &batch_accept,
            "acceptMetadataVersions",
            "MetadataVersionsAccepted",
        );

        let batch_revert = browser_graph(
            &server,
            &csrf,
            "mutation($id:ID!,$fields:[RevertMetadataFieldTargetInput!]!) { revertMetadataFields(input:{id:$id,fields:$fields}) { __typename } }",
            json!({
                "id": edition_id,
                "fields": [
                    {"fieldName": "publisher", "versionId": id::MetadataVersion::encode(prev_pub_v)},
                    {"fieldName": "subtitle", "versionId": null}
                ]
            }),
        )
        .await;
        assert_graph_result(
            &batch_revert,
            "revertMetadataFields",
            "MetadataFieldsReverted",
        );

        let restored_m = sqlx::query!(
            "SELECT publisher, publisher_version_id FROM manifestations WHERE id = $1",
            edition,
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(restored_m.publisher.as_deref(), Some("Original Press"));
        assert_eq!(restored_m.publisher_version_id, Some(prev_pub_v));

        let restored_w = sqlx::query!(
            "SELECT subtitle, subtitle_version_id FROM works WHERE id = $1",
            work,
        )
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(restored_w.subtitle, None);
        assert_eq!(restored_w.subtitle_version_id, None);
    }
}
