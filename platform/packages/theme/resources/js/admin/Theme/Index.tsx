import { Link, router } from "@inertiajs/react";
import {
    Check,
    ImageOff,
    LayoutTemplate,
    Maximize2,
    SearchX,
    Settings2,
    Trash2,
} from "lucide-react";
import { useRef, useState } from "react";
import { SearchInput } from "@admin/components/search-input";
import { Badge } from "@admin/components/ui/badge";
import { Button } from "@admin/components/ui/button";
import { Card } from "@admin/components/ui/card";
import { Dialog } from "@admin/components/ui/dialog";
import {
    DropdownMenu,
    DropdownMenuItem,
} from "@admin/components/ui/dropdown-menu";
import AdminLayout from "@admin/layouts/admin-layout";
import { useAdminTranslation } from "@admin/lib/translate";
import { normalizeSearch } from "@admin/lib/utils";

type Theme = {
    slug: string;
    name: string;
    description: string;
    version: string;
    author: string;
    inherit: string | null;
    screenshot: string;
    active: boolean;
};

function ThemePreview({
    theme,
    onPreview,
}: {
    theme: Theme;
    onPreview: () => void;
}) {
    const t = useAdminTranslation();
    const [failedSource, setFailedSource] = useState<string | null>(null);
    const hasPreview =
        theme.screenshot &&
        failedSource !== theme.screenshot &&
        !/\/vendor\/core\/core\/base\/images\/placeholder\.png(?:\?|$)/.test(
            theme.screenshot,
        );

    if (!hasPreview) {
        return (
            <div className="flex aspect-[16/10] flex-col items-center justify-center gap-1.5 rounded-md border bg-muted/30 px-2 text-center text-muted-foreground">
                <ImageOff aria-hidden="true" className="size-5" />
                <span className="sr-only text-xs sm:not-sr-only">
                    {t("No screenshot available")}
                </span>
            </div>
        );
    }

    return (
        <Button
            variant="ghost"
            className="relative aspect-[16/10] h-auto w-full overflow-hidden border-border bg-muted/30 p-0 sm:h-auto"
            aria-label={`${t("Preview")} · ${theme.name}`}
            title={t("Preview")}
            onClick={onPreview}
        >
            <img
                src={theme.screenshot}
                alt=""
                className="size-full object-cover object-top"
                loading={theme.active ? "eager" : "lazy"}
                onError={() => setFailedSource(theme.screenshot)}
            />
            <span className="absolute end-1 bottom-1 grid size-6 place-items-center rounded-sm border bg-card text-foreground sm:end-1.5 sm:bottom-1.5">
                <Maximize2 aria-hidden="true" className="size-3" />
            </span>
        </Button>
    );
}

function ThemeMetadata({ theme }: { theme: Theme }) {
    const t = useAdminTranslation();

    return (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">
            {theme.version && (
                <span>
                    {t("Version")}: {theme.version}
                </span>
            )}
            {theme.author && (
                <span>
                    {t("Theme author")}: {theme.author}
                </span>
            )}
            {theme.inherit && (
                <span>{t("Based on :name", { name: theme.inherit })}</span>
            )}
        </div>
    );
}

function ThemeRemoveMenu({
    name,
    onRemove,
}: {
    name: string;
    onRemove: (trigger: HTMLButtonElement | null) => void;
}) {
    const t = useAdminTranslation();
    const triggerRef = useRef<HTMLButtonElement>(null);

    return (
        <DropdownMenu
            label={t("Actions for :name", { name })}
            triggerRef={triggerRef}
        >
            <DropdownMenuItem
                destructive
                onSelect={() => onRemove(triggerRef.current)}
            >
                <Trash2 aria-hidden="true" />
                {t("Remove")}
            </DropdownMenuItem>
        </DropdownMenu>
    );
}

export default function Index({
    themes,
    urls,
    permissions,
}: {
    themes: Theme[];
    urls: { activate: string; remove: string; options: string | null };
    permissions: { activate: boolean; remove: boolean };
}) {
    const t = useAdminTranslation();
    const [query, setQuery] = useState("");
    const [preview, setPreview] = useState<Theme | null>(null);
    const [target, setTarget] = useState<{
        theme: Theme;
        remove: boolean;
    } | null>(null);
    const [busy, setBusy] = useState(false);
    const cancelButton = useRef<HTMLButtonElement>(null);
    const searchInput = useRef<HTMLInputElement>(null);
    const actionReturnFocus = useRef<HTMLElement>(null);
    const normalizedQuery = normalizeSearch(query);
    const visibleThemes = themes
        .filter((theme) =>
            normalizeSearch(
                [
                    theme.name,
                    theme.slug,
                    theme.author,
                    theme.description,
                    theme.version,
                    theme.inherit,
                ].join(" "),
            ).includes(normalizedQuery),
        )
        .sort((first, second) => Number(second.active) - Number(first.active));

    return (
        <AdminLayout
            title={t("Themes")}
            description={t("Choose and manage the appearance of your website.")}
        >
            <Card>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4 sm:px-5">
                    <SearchInput
                        ref={searchInput}
                        aria-label={t("Search themes")}
                        placeholder={t("Search themes")}
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        onClear={() => setQuery("")}
                        onKeyDown={(event) => {
                            if (event.key === "Escape") setQuery("");
                        }}
                        className="w-full sm:w-80"
                    />
                    <span
                        role="status"
                        className="text-sm text-muted-foreground tabular-nums"
                    >
                        {t(
                            visibleThemes.length === 1
                                ? ":count theme"
                                : ":count themes",
                            { count: visibleThemes.length },
                        )}
                    </span>
                </div>

                {visibleThemes.length ? (
                    <ul role="list" className="divide-y">
                        {visibleThemes.map((theme) => (
                            <li
                                key={theme.slug}
                                className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-start gap-x-3 gap-y-3 p-4 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-x-5 sm:p-5 lg:grid-cols-[12rem_minmax(0,1fr)_auto] lg:items-center"
                            >
                                <ThemePreview
                                    theme={theme}
                                    onPreview={() => setPreview(theme)}
                                />
                                <div className="min-w-0 space-y-2 [overflow-wrap:anywhere]">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                        <h2 className="min-w-0 text-base font-semibold tracking-tight">
                                            {theme.name}
                                        </h2>
                                        {theme.active && (
                                            <Badge variant="success">
                                                <Check
                                                    aria-hidden="true"
                                                    className="size-3"
                                                />
                                                {t("Active")}
                                            </Badge>
                                        )}
                                    </div>
                                    {theme.description && (
                                        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
                                            {theme.description}
                                        </p>
                                    )}
                                    <ThemeMetadata theme={theme} />
                                </div>
                                {theme.active
                                    ? urls.options && (
                                          <div className="col-start-2 lg:col-start-auto lg:justify-self-end">
                                              <Button variant="outline" asChild>
                                                  <Link href={urls.options}>
                                                      <Settings2 aria-hidden="true" />
                                                      {t("Theme options")}
                                                  </Link>
                                              </Button>
                                          </div>
                                      )
                                    : (permissions.activate ||
                                          permissions.remove) && (
                                          <div className="col-start-2 flex flex-wrap items-center gap-2 lg:col-start-auto lg:justify-self-end">
                                              {permissions.activate && (
                                                  <Button
                                                      onClick={(event) => {
                                                          actionReturnFocus.current =
                                                              event.currentTarget;
                                                          setTarget({
                                                              theme,
                                                              remove: false,
                                                          });
                                                      }}
                                                  >
                                                      {t("Activate")}
                                                  </Button>
                                              )}
                                              {permissions.remove && (
                                                  <ThemeRemoveMenu
                                                      name={theme.name}
                                                      onRemove={(trigger) => {
                                                          actionReturnFocus.current =
                                                              trigger;
                                                          setTarget({
                                                              theme,
                                                              remove: true,
                                                          });
                                                      }}
                                                  />
                                              )}
                                          </div>
                                      )}
                            </li>
                        ))}
                    </ul>
                ) : (
                    <div className="flex flex-col items-center gap-3 px-5 py-12 text-center">
                        {normalizedQuery ? (
                            <SearchX
                                aria-hidden="true"
                                className="size-8 text-muted-foreground"
                            />
                        ) : (
                            <LayoutTemplate
                                aria-hidden="true"
                                className="size-8 text-muted-foreground"
                            />
                        )}
                        <p className="text-sm text-muted-foreground">
                            {t(
                                normalizedQuery
                                    ? "No results found"
                                    : "No themes installed",
                            )}
                        </p>
                        {normalizedQuery && (
                            <Button
                                variant="outline"
                                onClick={() => {
                                    setQuery("");
                                    searchInput.current?.focus();
                                }}
                            >
                                {t("Clear search")}
                            </Button>
                        )}
                    </div>
                )}
            </Card>

            <Dialog
                open={!!preview}
                onOpenChange={(open) => !open && setPreview(null)}
                title={preview?.name ?? t("Preview")}
                size="xl"
            >
                {preview && (
                    <img
                        src={preview.screenshot}
                        alt={preview.name}
                        className="mx-auto max-h-[calc(100dvh-10rem)] max-w-full rounded-md border object-contain"
                    />
                )}
            </Dialog>
            <Dialog
                open={!!target}
                onOpenChange={(open) => !open && !busy && setTarget(null)}
                title={t(target?.remove ? "Remove theme" : "Activate theme")}
                description={target?.theme.name}
                size="sm"
                initialFocusRef={cancelButton}
                returnFocusRef={actionReturnFocus}
                closeDisabled={busy}
                footer={
                    <>
                        <Button
                            ref={cancelButton}
                            variant="outline"
                            disabled={busy}
                            onClick={() => setTarget(null)}
                        >
                            {t("Cancel")}
                        </Button>
                        <Button
                            variant={target?.remove ? "destructive" : "default"}
                            loading={busy}
                            onClick={() => {
                                if (!target) return;
                                setBusy(true);
                                router.post(
                                    target.remove ? urls.remove : urls.activate,
                                    { theme: target.theme.slug },
                                    {
                                        onSuccess: () => {
                                            actionReturnFocus.current =
                                                searchInput.current;
                                            setTarget(null);
                                        },
                                        onFinish: () => setBusy(false),
                                    },
                                );
                            }}
                        >
                            {t(target?.remove ? "Remove" : "Activate")}
                        </Button>
                    </>
                }
            >
                <p className="text-sm leading-relaxed text-muted-foreground">
                    {t(
                        target?.remove
                            ? "This action cannot be undone."
                            : "This changes the public website theme.",
                    )}
                </p>
            </Dialog>
        </AdminLayout>
    );
}
