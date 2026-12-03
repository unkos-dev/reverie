import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { commitMutation, graphql } from "relay-runtime";

import { ApiError } from "@/api/errors";
import { GraphQLExecutionError } from "@/api/graphql";
import { confirmedRelayEnvironment } from "@/lib/relay/environment";
import type {
  ThemePreference as GraphQLThemePreference,
  ThemeProviderMutation,
} from "@/lib/relay/__generated__/ThemeProviderMutation.graphql";
import {
  readThemeCookie,
  writeThemeCookie,
  readPaletteCookie,
  writePaletteCookie,
  type Palette,
  type ThemePreference,
} from "./cookie";
const mutation = graphql`
  mutation ThemeProviderMutation($input: UpdateThemePreferenceInput!) {
    updateThemePreference(input: $input) {
      __typename
      ... on ThemePreferenceUpdated {
        viewer {
          id
          themePreference
        }
      }
    }
  }
`;

const graphqlPreferences = {
  system: "SYSTEM",
  light: "LIGHT",
  dark: "DARK",
} as const satisfies Record<ThemePreference, GraphQLThemePreference>;

const cookiePreferences: Partial<Record<GraphQLThemePreference, ThemePreference>> = {
  SYSTEM: "system",
  LIGHT: "light",
  DARK: "dark",
};

const PATCH_FAILURE_MESSAGE = "Could not save theme preference. Choose a theme to try again.";

type EffectiveTheme = "light" | "dark";

type ThemeContextValue = {
  preference: ThemePreference;
  effective: EffectiveTheme;
  failure: string | null;
  palette: Palette;
  reconcilePreference: (serverPreference: GraphQLThemePreference) => void;
  setPreference: (next: ThemePreference, palette?: Palette) => Promise<void>;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

const BROADCAST_CHANNEL = "reverie-theme";

type InitialState = {
  preference: ThemePreference;
  effective: EffectiveTheme;
};

/** Synchronous initial-state derivation. preference comes from the cookie
 *  (so we keep "system" intent); effective comes from <html data-theme>
 *  (which the FOUC script already resolved), with a matchMedia fallback
 *  when dataset.theme is missing. */
function deriveInitialState(): InitialState {
  const stored = readThemeCookie();
  const preference: ThemePreference = stored ?? "system";

  const painted = document.documentElement.dataset.theme;
  let effective: EffectiveTheme;
  if (painted === "dark" || painted === "light") {
    effective = painted;
  } else if (preference === "system") {
    effective = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  } else {
    effective = preference;
  }
  return { preference, effective };
}

function applyEffective(theme: EffectiveTheme): void {
  document.documentElement.dataset.theme = theme;
}

function applyPalette(preference: ThemePreference, palette: Palette): void {
  document.documentElement.dataset.palette = preference === "dark" ? palette : "periwinkle";
}

function resolveEffective(preference: ThemePreference, systemDark: boolean): EffectiveTheme {
  if (preference === "system") return systemDark ? "dark" : "light";
  return preference;
}

type ThemeProviderProps = {
  children: ReactNode;
};

/** Apply device theme preferences and persist authenticated changes through Relay. */
export function ThemeProvider({ children }: Readonly<ThemeProviderProps>): ReactElement {
  const initial = useMemo(() => deriveInitialState(), []);
  const [preference, setPreferenceState] = useState<ThemePreference>(initial.preference);
  const [effective, setEffectiveState] = useState<EffectiveTheme>(initial.effective);
  const [palette, setPalette] = useState<Palette>(readPaletteCookie);
  const [failure, setFailure] = useState<string | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const mountPreferenceRef = useRef<ThemePreference>(initial.preference);
  const userChangedRef = useRef(false);

  // System-preference media query: keep `effective` in sync when the user
  // chose `system` and the OS toggles light/dark mid-session.
  useEffect(() => {
    const mql = matchMedia("(prefers-color-scheme: dark)");
    const onChange = (): void => {
      setPreferenceState((prefRef) => {
        if (prefRef === "system") {
          const next = resolveEffective("system", mql.matches);
          setEffectiveState(next);
          applyEffective(next);
        }
        return prefRef;
      });
    };
    mql.addEventListener("change", onChange);
    return () => {
      mql.removeEventListener("change", onChange);
    };
  }, []);

  // Apply theme changes from other tabs without saving them again.
  useEffect(() => {
    const channel = new BroadcastChannel(BROADCAST_CHANNEL);
    channelRef.current = channel;
    // BroadcastChannel.close() in the cleanup releases the listener;
    // explicit removeEventListener + named handler would be redundant.
    channel.addEventListener("message", (event) => {
      const msg = event.data as { preference?: unknown; palette?: unknown };
      const candidate = msg.preference;
      if (candidate !== "system" && candidate !== "light" && candidate !== "dark") {
        return;
      }
      userChangedRef.current = true;
      const systemDark = matchMedia("(prefers-color-scheme: dark)").matches;
      const nextEffective = resolveEffective(candidate, systemDark);
      const nextPalette = msg.palette === "monochrome" ? "monochrome" : "periwinkle";
      writePaletteCookie(nextPalette);
      applyPalette(candidate, nextPalette);
      setPalette(nextPalette);
      writeThemeCookie(candidate);
      applyEffective(nextEffective);
      setPreferenceState(candidate);
      setEffectiveState(nextEffective);
    });
    return () => {
      channel.close();
      channelRef.current = null;
    };
  }, []);

  const reconcilePreference = useCallback((serverPreference: GraphQLThemePreference): void => {
    const next = cookiePreferences[serverPreference];
    if (next === undefined || next === mountPreferenceRef.current || userChangedRef.current) return;
    const nextEffective = resolveEffective(
      next,
      matchMedia("(prefers-color-scheme: dark)").matches,
    );
    writeThemeCookie(next);
    applyEffective(nextEffective);
    applyPalette(next, readPaletteCookie());
    setPreferenceState(next);
    setEffectiveState(nextEffective);
  }, []);

  const setPreference = useCallback(
    async (next: ThemePreference, nextPalette: Palette = "periwinkle"): Promise<void> => {
      const previousPreference = preference;
      const previousEffective = effective;
      const previousPalette = palette;
      userChangedRef.current = true;
      setFailure(null);
      const systemDark = matchMedia("(prefers-color-scheme: dark)").matches;
      const nextEffective = resolveEffective(next, systemDark);

      writePaletteCookie(nextPalette);
      applyPalette(next, nextPalette);
      setPalette(nextPalette);
      writeThemeCookie(next);
      applyEffective(nextEffective);
      setPreferenceState(next);
      setEffectiveState(nextEffective);

      const environment = confirmedRelayEnvironment();
      if (environment === null) {
        channelRef.current?.postMessage({ preference: next, palette: nextPalette });
        return;
      }

      await new Promise<void>((resolve) => {
        commitMutation<ThemeProviderMutation>(environment, {
          mutation,
          variables: { input: { themePreference: graphqlPreferences[next] } },
          onCompleted(response: Partial<ThemeProviderMutation["response"]> | undefined) {
            if (response?.updateThemePreference?.__typename === "ThemePreferenceUpdated")
              channelRef.current?.postMessage({ preference: next, palette: nextPalette });
            resolve();
          },
          onUnsubscribe: resolve,
          onError(error) {
            const validation =
              (error instanceof GraphQLExecutionError &&
                error.errors.at(0)?.extensions?.code === "validation") ||
              (error instanceof ApiError &&
                error.status >= 400 &&
                error.status < 500 &&
                ![401, 403, 428].includes(error.status));
            if (validation) {
              if (readThemeCookie() === next) {
                writePaletteCookie(previousPalette);
                applyPalette(previousPreference, previousPalette);
                setPalette(previousPalette);
                writeThemeCookie(previousPreference);
                applyEffective(previousEffective);
                setPreferenceState(previousPreference);
                setEffectiveState(previousEffective);
              }
              setFailure(PATCH_FAILURE_MESSAGE);
            } else {
              console.warn("Theme save failed. Keeping the local preference.", error);
              channelRef.current?.postMessage({ preference: next, palette: nextPalette });
            }
            resolve();
          },
        });
      });
    },
    [preference, effective, palette],
  );

  const value = useMemo<ThemeContextValue>(
    () => ({ preference, effective, palette, failure, reconcilePreference, setPreference }),
    [preference, effective, palette, failure, reconcilePreference, setPreference],
  );

  return <ThemeContext value={value}>{children}</ThemeContext>;
}

/**
 * Consume the theme context. Throws when called outside a `ThemeProvider`
 * subtree — preferred over returning `null` and forcing every callsite
 * to nullable-handle a developer mistake. The provider must wrap any
 * component that touches theme state.
 *
 * @returns `{ preference, effective, setPreference }` from the surrounding
 *   `ThemeProvider`. `preference` is what the user chose (incl. `"system"`);
 *   `effective` is the concrete `"light"`/`"dark"` actually applied;
 *   `setPreference` applies the optimistic update and saves it through Relay.
 * @throws Error if no `ThemeProvider` is mounted above the caller.
 */
// oxlint-disable-next-line react/only-export-components -- co-locating the hook with the provider keeps the public API discoverable.
export function useTheme(): ThemeContextValue {
  const ctx = use(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return ctx;
}
