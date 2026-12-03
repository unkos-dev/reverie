use std::collections::HashMap;
use std::sync::Arc;

use async_graphql::dataloader::{DataLoader, HashMapCache, Loader};
use tokio::sync::OnceCell;
use uuid::Uuid;

use crate::auth::middleware::CurrentUser;
use crate::error::AppError;
use crate::services::account::{self, AccountProfile};
use crate::services::reader::{
    self, BookRecord, InvalidCursor, RelationKey, RelationPage, SeriesRecord, ShelfRecord,
    WorkRecord,
};
use crate::state::AppState;

pub(super) struct ReaderLoader {
    pub(super) user: CurrentUser,
    pub(super) state: AppState,
    account_profile: OnceCell<async_graphql::Result<AccountProfile>>,
}
pub(super) type RequestLoader = DataLoader<ReaderLoader, HashMapCache>;

impl ReaderLoader {
    pub(super) async fn account_profile(&self) -> async_graphql::Result<&AccountProfile> {
        self.account_profile
            .get_or_init(|| async {
                account::get_profile(&self.state.pool, self.user.user_id)
                    .await
                    .map_err(super::safe_error)
            })
            .await
            .as_ref()
            .map_err(Clone::clone)
    }
}

pub(super) fn request_loader(user: CurrentUser, state: AppState) -> RequestLoader {
    DataLoader::with_cache(
        ReaderLoader {
            user,
            state,
            account_profile: OnceCell::new(),
        },
        tokio::spawn,
        HashMapCache::default(),
    )
}

impl Loader<Uuid> for ReaderLoader {
    type Value = BookRecord;
    type Error = Arc<AppError>;
    async fn load(&self, keys: &[Uuid]) -> Result<HashMap<Uuid, Self::Value>, Self::Error> {
        reader::book_records(&self.user, &self.state, keys)
            .await
            .map_err(Arc::new)
    }
}

macro_rules! domain_loader {
    ($key:ident, $value:ty, $operation:ident) => {
        #[derive(Clone, Copy, Debug, Hash, PartialEq, Eq)]
        pub(super) struct $key(pub(super) Uuid);
        impl Loader<$key> for ReaderLoader {
            type Value = Arc<$value>;
            type Error = Arc<AppError>;
            async fn load(&self, keys: &[$key]) -> Result<HashMap<$key, Self::Value>, Self::Error> {
                let ids: Vec<_> = keys.iter().map(|key| key.0).collect();
                reader::$operation(&self.user, &self.state, &ids)
                    .await
                    .map(|rows| {
                        rows.into_iter()
                            .map(|(id, row)| ($key(id), Arc::new(row)))
                            .collect()
                    })
                    .map_err(Arc::new)
            }
        }
    };
}

domain_loader!(WorkKey, WorkRecord, work_records);
domain_loader!(ShelfKey, ShelfRecord, shelf_records);
domain_loader!(SeriesKey, SeriesRecord, series_records);
domain_loader!(LockedFieldsKey, Vec<String>, locked_fields);

impl Loader<RelationKey> for ReaderLoader {
    type Value = Result<RelationPage, InvalidCursor>;
    type Error = Arc<AppError>;
    async fn load(
        &self,
        keys: &[RelationKey],
    ) -> Result<HashMap<RelationKey, Self::Value>, Self::Error> {
        reader::relation_pages(&self.user, &self.state, keys)
            .await
            .map_err(Arc::new)
    }
}

pub(super) fn batch_error(error: &Arc<AppError>) -> async_graphql::Error {
    match error.as_ref() {
        AppError::InvalidCursor => super::safe_error(AppError::InvalidCursor),
        AppError::Validation(detail) => super::safe_error(AppError::Validation(detail.clone())),
        _ => {
            tracing::error!(error = ?error, "Reader batch failed");
            super::safe_error(AppError::Internal(anyhow::anyhow!("Reader batch failed")))
        }
    }
}

impl Loader<crate::services::metadata::editing::SnapshotKey> for ReaderLoader {
    type Value = Arc<crate::services::metadata::editing::MetadataSnapshot>;
    type Error = Arc<AppError>;
    async fn load(
        &self,
        keys: &[crate::services::metadata::editing::SnapshotKey],
    ) -> Result<HashMap<crate::services::metadata::editing::SnapshotKey, Self::Value>, Self::Error>
    {
        crate::services::metadata::editing::snapshot_pages(&self.user, &self.state, keys)
            .await
            .map(|rows| {
                rows.into_iter()
                    .map(|(key, value)| (key, Arc::new(value)))
                    .collect()
            })
            .map_err(Arc::new)
    }
}
