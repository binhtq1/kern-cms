import { BulkSelectionBar } from "@admin/components/bulk-selection-bar";
import { SearchInput } from "@admin/components/search-input";
import { notify } from "@admin/components/toast";
import { Badge } from "@admin/components/ui/badge";
import { Button } from "@admin/components/ui/button";
import { Card } from "@admin/components/ui/card";
import { Checkbox } from "@admin/components/ui/checkbox";
import { Dialog } from "@admin/components/ui/dialog";
import {
    DropdownMenu,
    DropdownMenuItem,
    DropdownMenuSeparator,
} from "@admin/components/ui/dropdown-menu";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@admin/components/ui/table";
import AdminLayout from "@admin/layouts/admin-layout";
import { useAdminTranslation } from "@admin/lib/translate";
import { cn } from "@admin/lib/utils";
import { Head, router } from "@inertiajs/react";
import axios from "axios";
import { Info, SearchX, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Plugin = {
    id: string;
    name: string;
    description: string;
    version: string;
    active: boolean;
    image: string | null;
    author: string | null;
    authorUrl: string | null;
};
type Permissions = { edit: boolean; remove: boolean };
type Action = "activate" | "deactivate" | "remove";
type View = Action | "details";
type Status = "all" | "active" | "inactive";
type PluginDialog =
    | { view: "details"; plugin: Plugin }
    | { view: "deactivate" | "remove"; plugin: Plugin }
    | { view: "bulk"; action: Action; plugins: Plugin[] };
type BulkResult = {
    id: string;
    status: "completed" | "skipped" | "failed";
    message?: string;
    active: boolean;
    installed: boolean;
};

const actions: Action[] = ["activate", "deactivate", "remove"];
const actionLabels = {
    activate: "Activate",
    deactivate: "Deactivate",
    remove: "Remove",
} as const;
const bulkTitles = {
    activate: "Activate :count plugins?",
    deactivate: "Deactivate :count plugins?",
    remove: "Remove :count plugins?",
} as const;

const statusLabels = {
    all: "All",
    active: "Active",
    inactive: "Inactive",
} as const;
const statuses: Status[] = ["all", "active", "inactive"];

function matchesStatus(plugin: Plugin, status: Status) {
    return status === "all" || plugin.active === (status === "active");
}

function PluginStatus({ active }: { active: boolean }) {
    const t = useAdminTranslation();
    return (
        <Badge
            variant={active ? "success" : "outline"}
            className="shrink-0 whitespace-nowrap"
        >
            {t(active ? "Active" : "Inactive")}
        </Badge>
    );
}

function PluginRow({
    plugin,
    permissions,
    busy,
    loading,
    error,
    selection,
    onAction,
}: {
    plugin: Plugin;
    permissions: Permissions;
    busy: boolean;
    loading?: Action;
    error?: string;
    selection?: {
        checked: boolean;
        disabled: boolean;
        onChange: (checked: boolean) => void;
    };
    onAction: (view: View, plugin: Plugin, trigger: HTMLElement | null) => void;
}) {
    const t = useAdminTranslation();
    const menuButton = useRef<HTMLButtonElement>(null);
    const toggle = plugin.active ? "deactivate" : "activate";
    const toggleLabel = t(plugin.active ? "Deactivate" : "Activate");
    const canRemove = permissions.remove && !plugin.active;

    return (
        <TableRow
            role="row"
            aria-busy={Boolean(loading)}
            className={cn(
                "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3 lg:table-row lg:p-0",
                selection && "grid-cols-[auto_minmax(0,1fr)_auto]",
                selection?.checked && "bg-muted/30",
            )}
        >
            {selection && (
                <TableCell
                    role="cell"
                    className="row-span-2 self-start p-0 lg:px-4 lg:py-3"
                >
                    <Checkbox
                        checked={selection.checked}
                        disabled={selection.disabled}
                        aria-label={t("Select plugin :name", {
                            name: plugin.name,
                        })}
                        onCheckedChange={(checked) =>
                            selection.onChange(checked === true)
                        }
                    />
                </TableCell>
            )}
            <TableCell
                role="cell"
                className="col-span-2 min-w-0 p-0 lg:px-4 lg:py-3"
            >
                <div className="flex min-w-0 items-start justify-between gap-3">
                    <div className="min-w-0">
                        <span className="font-medium [overflow-wrap:anywhere]">
                            {plugin.name}
                        </span>
                        {plugin.description && (
                            <p className="mt-0.5 hidden truncate text-xs text-muted-foreground lg:block">
                                {plugin.description}
                            </p>
                        )}
                    </div>
                    <div className="lg:hidden">
                        <PluginStatus active={plugin.active} />
                    </div>
                </div>
                {error && (
                    <p role="alert" className="mt-2 text-xs text-destructive">
                        {error}
                    </p>
                )}
            </TableCell>
            <TableCell role="cell" className="hidden lg:table-cell">
                <PluginStatus active={plugin.active} />
            </TableCell>
            <TableCell
                role="cell"
                className="min-w-0 break-all p-0 text-xs text-muted-foreground tabular-nums lg:px-4 lg:py-3 lg:text-sm"
            >
                {plugin.version && (
                    <span className="lg:sr-only">{t("Version")} </span>
                )}
                {plugin.version || "—"}
            </TableCell>
            <TableCell role="cell" className="p-0 lg:px-4 lg:py-2">
                <div className="flex items-center justify-end gap-1.5">
                    {permissions.edit && (
                        <Button
                            variant="outline"
                            size="sm"
                            loading={loading === toggle}
                            disabled={busy}
                            aria-label={`${toggleLabel} · ${plugin.name}`}
                            onClick={(event) =>
                                onAction(toggle, plugin, event.currentTarget)
                            }
                        >
                            {toggleLabel}
                        </Button>
                    )}
                    <DropdownMenu
                        label={t("Actions for :name", { name: plugin.name })}
                        triggerRef={menuButton}
                        loading={loading === "remove"}
                    >
                        <DropdownMenuItem
                            onSelect={() =>
                                onAction("details", plugin, menuButton.current)
                            }
                        >
                            <Info aria-hidden="true" />
                            {t("Details")}
                        </DropdownMenuItem>
                        {canRemove && (
                            <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                    destructive
                                    disabled={busy}
                                    onSelect={() =>
                                        onAction(
                                            "remove",
                                            plugin,
                                            menuButton.current,
                                        )
                                    }
                                >
                                    <Trash2 aria-hidden="true" />
                                    {t("Remove")}
                                </DropdownMenuItem>
                            </>
                        )}
                    </DropdownMenu>
                </div>
            </TableCell>
        </TableRow>
    );
}

function PluginDetails({ plugin }: { plugin: Plugin }) {
    const t = useAdminTranslation();
    return (
        <div className="space-y-4">
            {plugin.image && (
                <img
                    src={plugin.image}
                    alt=""
                    width={640}
                    height={320}
                    className="aspect-[2/1] w-full rounded-md border bg-muted/30 object-contain dark:brightness-150"
                />
            )}
            {plugin.description && (
                <p className="text-sm leading-relaxed text-muted-foreground">
                    {plugin.description}
                </p>
            )}
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2 text-sm">
                <dt className="text-muted-foreground">{t("Status")}</dt>
                <dd>
                    <PluginStatus active={plugin.active} />
                </dd>
                <dt className="text-muted-foreground">{t("Version")}</dt>
                <dd className="[overflow-wrap:anywhere]">
                    {plugin.version || "—"}
                </dd>
                {plugin.author && (
                    <>
                        <dt className="text-muted-foreground">
                            {t("Plugin author")}
                        </dt>
                        <dd className="[overflow-wrap:anywhere]">
                            {plugin.authorUrl ? (
                                <a
                                    href={plugin.authorUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-primary-ink underline underline-offset-4"
                                >
                                    {plugin.author}
                                </a>
                            ) : (
                                plugin.author
                            )}
                        </dd>
                    </>
                )}
            </dl>
        </div>
    );
}

export default function Plugins({
    title,
    plugins,
    permissions,
    urls,
}: {
    title: string;
    plugins: Plugin[];
    permissions: Permissions;
    urls: {
        requirements: string;
        status: string;
        remove: string;
        bulk: string;
    };
}) {
    const t = useAdminTranslation();
    const [query, setQuery] = useState("");
    const [filter, setFilter] = useState<Status>("all");
    const [selected, setSelected] = useState<string[]>([]);
    const [dialog, setDialog] = useState<PluginDialog | null>(null);
    const [busy, setBusy] = useState<{ ids: string[]; action: Action } | null>(
        null,
    );
    const [error, setError] = useState<{ id: string; message: string } | null>(
        null,
    );
    const [bulkError, setBulkError] = useState("");
    const [bulkFeedback, setBulkFeedback] = useState<{
        summary: string;
        failures: { id: string; name: string; message: string }[];
    } | null>(null);
    const [snapshot, setSnapshot] = useState<{
        source: Plugin[];
        items: Plugin[];
    } | null>(null);
    const processing = useRef<AbortController | null>(null);
    const searchInput = useRef<HTMLInputElement>(null);
    const actionReturnFocus = useRef<HTMLElement>(null);
    const cancelButton = useRef<HTMLButtonElement>(null);
    const installed = snapshot?.source === plugins ? snapshot.items : plugins;
    const terms = query.trim().toLocaleLowerCase();
    const searched = installed.filter((plugin) =>
        `${plugin.name} ${plugin.author ?? ""} ${plugin.description}`
            .toLocaleLowerCase()
            .includes(terms),
    );
    const visible = searched
        .filter((plugin) => matchesStatus(plugin, filter))
        .sort(
            (first, second) =>
                Number(second.active) - Number(first.active) ||
                first.name.localeCompare(second.name),
        );
    const canSelect = permissions.edit || permissions.remove;
    const selectable = visible.filter(
        (plugin) => permissions.edit || (permissions.remove && !plugin.active),
    );
    const selectedPlugins = selectable.filter((plugin) =>
        selected.includes(plugin.id),
    );
    const allSelected =
        selectable.length > 0 && selectedPlugins.length === selectable.length;
    const renderSelectAll = (id?: string) => (
        <Checkbox
            id={id}
            data-bulk-select-all
            aria-label={t("Select all")}
            checked={allSelected}
            indeterminate={selectedPlugins.length > 0 && !allSelected}
            disabled={Boolean(busy) || !selectable.length}
            onCheckedChange={(checked) =>
                setSelected(
                    checked === true
                        ? selectable.map((plugin) => plugin.id)
                        : [],
                )
            }
        />
    );
    const activeSelected = selectedPlugins.filter((plugin) => plugin.active);
    const bulkTargets = {
        activate: selectedPlugins.filter((plugin) => !plugin.active),
        deactivate: activeSelected,
        remove: activeSelected.length ? [] : selectedPlugins,
    };
    const bulkDialog = dialog?.view === "bulk" ? dialog : null;
    const details = dialog?.view === "details" ? dialog.plugin : null;
    const singleConfirmation =
        dialog?.view === "deactivate" || dialog?.view === "remove"
            ? dialog
            : null;
    const confirmAction = bulkDialog?.action ?? singleConfirmation?.view;
    const dialogBusy = Boolean(confirmAction && busy);
    const dialogError = bulkDialog
        ? bulkError
        : singleConfirmation && error?.id === singleConfirmation.plugin.id
          ? error.message
          : null;

    useEffect(
        () => () => {
            processing.current?.abort();
            processing.current = null;
        },
        [],
    );

    async function runOperation(
        action: Action,
        ids: string[],
        execute: (signal: AbortSignal) => Promise<void>,
        onError: (message: string) => void,
    ) {
        if (processing.current) return;
        const request = new AbortController();
        processing.current = request;
        setBusy({ ids, action });
        setError(null);
        setBulkError("");
        setBulkFeedback(null);

        function finish() {
            if (processing.current !== request) return;
            processing.current = null;
            setBusy(null);
            requestAnimationFrame(() => {
                if (document.activeElement === document.body) {
                    const original = actionReturnFocus.current;
                    (original?.isConnected
                        ? original
                        : searchInput.current
                    )?.focus({ preventScroll: true });
                }
            });
        }

        try {
            await execute(request.signal);
        } catch (failure) {
            if (request.signal.aborted) return;
            onError(
                axios.isAxiosError(failure)
                    ? failure.response?.data?.message || failure.message
                    : failure instanceof Error
                      ? failure.message
                      : t("Something went wrong"),
            );
            finish();
            return;
        }

        if (request.signal.aborted) return;
        let reloadStarted = false;
        try {
            router.reload({
                onStart: () => {
                    reloadStarted = true;
                },
                onFinish: finish,
            });
        } catch {
            notify(t("Something went wrong"), true);
        } finally {
            if (!reloadStarted) finish();
        }
    }

    function perform(plugin: Plugin, action: Action) {
        return runOperation(
            action,
            [plugin.id],
            async (signal) => {
                if (action === "activate") {
                    const { data } = await axios.post(
                        urls.requirements,
                        { name: plugin.id },
                        { signal },
                    );
                    if (data.error) throw new Error(data.message);
                }
                const { data } = await axios.request({
                    method: action === "remove" ? "delete" : "put",
                    url:
                        action === "remove"
                            ? urls.remove.replace(
                                  "__PLUGIN__",
                                  encodeURIComponent(plugin.id),
                              )
                            : urls.status,
                    data: { name: plugin.id },
                    signal,
                });
                if (data.error) throw new Error(data.message);

                const active = data.data?.status
                    ? data.data.status === "activated"
                    : action === "activate";
                setSnapshot({
                    source: plugins,
                    items:
                        action === "remove"
                            ? installed.filter((item) => item.id !== plugin.id)
                            : installed.map((item) =>
                                  item.id === plugin.id
                                      ? { ...item, active }
                                      : item,
                              ),
                });
                setSelected((current) =>
                    current.filter((id) => id !== plugin.id),
                );
                setDialog((current) =>
                    (current?.view === "deactivate" ||
                        current?.view === "remove") &&
                    current.plugin.id === plugin.id
                        ? null
                        : current,
                );
                notify(
                    t(
                        action === "remove"
                            ? "Removed :name"
                            : active
                              ? "Activated :name"
                              : "Deactivated :name",
                        { name: plugin.name },
                    ),
                );
            },
            (message) => setError({ id: plugin.id, message }),
        );
    }

    function performBulk(action: Action, targets: Plugin[]) {
        const ids = targets.map((plugin) => plugin.id);

        return runOperation(
            action,
            ids,
            async (signal) => {
                const { data } = await axios.post<{
                    error: boolean;
                    message?: string;
                    data: BulkResult[];
                }>(urls.bulk, { action, plugins: ids }, { signal });
                if (data.error) throw new Error(data.message);

                const results = new Map(
                    data.data.map((result) => [result.id, result]),
                );
                setSnapshot({
                    source: plugins,
                    items: installed.flatMap((plugin) => {
                        const result = results.get(plugin.id);
                        if (!result) return [plugin];
                        return result.installed
                            ? [{ ...plugin, active: result.active }]
                            : [];
                    }),
                });
                setSelected((current) =>
                    current.filter(
                        (id) =>
                            !results.has(id) ||
                            results.get(id)?.status === "failed",
                    ),
                );
                const failures = targets.flatMap((plugin) => {
                    const result = results.get(plugin.id);
                    return result?.status === "failed"
                        ? [
                              {
                                  id: plugin.id,
                                  name: plugin.name,
                                  message:
                                      result.message ??
                                      t("Something went wrong"),
                              },
                          ]
                        : [];
                });
                const summary = t(
                    "Completed :completed · Skipped :skipped · Failed :failed",
                    {
                        completed: data.data.filter(
                            (result) => result.status === "completed",
                        ).length,
                        skipped: data.data.filter(
                            (result) => result.status === "skipped",
                        ).length,
                        failed: failures.length,
                    },
                );
                setDialog((current) =>
                    current?.view === "bulk" ? null : current,
                );
                if (failures.length) setBulkFeedback({ summary, failures });
                else notify(summary);
            },
            setBulkError,
        );
    }

    function updateQuery(value: string) {
        setQuery(value);
        setSelected([]);
        setBulkFeedback(null);
    }

    function updateFilter(value: Status) {
        setFilter(value);
        setSelected([]);
        setBulkFeedback(null);
    }

    function handleAction(
        view: View,
        plugin: Plugin,
        trigger: HTMLElement | null,
    ) {
        if (view !== "details" && processing.current) return;
        actionReturnFocus.current = trigger;
        if (view === "activate") {
            void perform(plugin, view);
            return;
        }
        if (view === "details") {
            setDialog({ plugin, view });
            return;
        }
        setError(null);
        setDialog({ plugin, view });
    }

    return (
        <AdminLayout title={title}>
            <Head title={title} />
            <Card>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
                    <SearchInput
                        ref={searchInput}
                        onClear={() => updateQuery("")}
                        aria-label={t("Search plugins")}
                        placeholder={t("Search plugins")}
                        value={query}
                        onChange={(event) => updateQuery(event.target.value)}
                        className="w-full sm:max-w-sm"
                    />
                    <div
                        role="group"
                        aria-label={t("Status")}
                        className="flex flex-wrap items-center gap-2"
                    >
                        {statuses.map((status) => (
                            <Button
                                key={status}
                                variant={
                                    filter === status ? "default" : "outline"
                                }
                                aria-pressed={filter === status}
                                onClick={() => updateFilter(status)}
                            >
                                {t(statusLabels[status])} (
                                {
                                    searched.filter((plugin) =>
                                        matchesStatus(plugin, status),
                                    ).length
                                }
                                )
                            </Button>
                        ))}
                    </div>
                </div>

                {bulkFeedback && (
                    <div
                        role="alert"
                        className="space-y-1 border-b px-4 py-3 text-sm text-destructive"
                    >
                        <p className="font-medium">{bulkFeedback.summary}</p>
                        <ul className="list-disc space-y-1 ps-5">
                            {bulkFeedback.failures.map((failure) => (
                                <li key={failure.id}>
                                    {failure.name} · {failure.message}
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
                {canSelect && visible.length > 0 && (
                    <div className="flex items-center gap-3 border-b px-4 text-sm lg:hidden">
                        {renderSelectAll("plugin-select-all")}
                        <label
                            htmlFor="plugin-select-all"
                            className="cursor-pointer"
                        >
                            {t("Select all")}
                        </label>
                    </div>
                )}
                {error &&
                    !dialogError &&
                    !visible.some((plugin) => plugin.id === error.id) && (
                        <p
                            role="alert"
                            className="border-b px-4 py-3 text-sm text-destructive"
                        >
                            {error.message}
                        </p>
                    )}
                {visible.length > 0 ? (
                    <Table
                        className="block lg:table lg:table-fixed"
                        aria-label={title}
                        role="table"
                    >
                        <TableHeader
                            role="rowgroup"
                            className="hidden lg:table-header-group"
                        >
                            <TableRow
                                role="row"
                                className="hover:bg-transparent"
                            >
                                {canSelect && (
                                    <TableHead
                                        role="columnheader"
                                        className="w-14"
                                    >
                                        {renderSelectAll()}
                                    </TableHead>
                                )}
                                <TableHead
                                    role="columnheader"
                                    className="text-start"
                                >
                                    {t("Plugin")}
                                </TableHead>
                                <TableHead
                                    role="columnheader"
                                    className="w-36 text-start"
                                >
                                    {t("Status")}
                                </TableHead>
                                <TableHead
                                    role="columnheader"
                                    className="w-28 text-start"
                                >
                                    {t("Version")}
                                </TableHead>
                                <TableHead
                                    role="columnheader"
                                    className="w-40 text-end"
                                >
                                    {t("Actions")}
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody
                            role="rowgroup"
                            className="block lg:table-row-group"
                        >
                            {visible.map((plugin) => (
                                <PluginRow
                                    key={plugin.id}
                                    plugin={plugin}
                                    permissions={permissions}
                                    busy={Boolean(busy)}
                                    loading={
                                        busy?.ids.includes(plugin.id)
                                            ? busy.action
                                            : undefined
                                    }
                                    error={
                                        !dialogError && error?.id === plugin.id
                                            ? error.message
                                            : undefined
                                    }
                                    selection={
                                        canSelect
                                            ? {
                                                  checked: selectedPlugins.some(
                                                      (item) =>
                                                          item.id === plugin.id,
                                                  ),
                                                  disabled:
                                                      Boolean(busy) ||
                                                      (!permissions.edit &&
                                                          plugin.active),
                                                  onChange: (checked) =>
                                                      setSelected((current) =>
                                                          checked
                                                              ? [
                                                                    ...current,
                                                                    plugin.id,
                                                                ]
                                                              : current.filter(
                                                                    (id) =>
                                                                        id !==
                                                                        plugin.id,
                                                                ),
                                                      ),
                                              }
                                            : undefined
                                    }
                                    onAction={handleAction}
                                />
                            ))}
                        </TableBody>
                    </Table>
                ) : (
                    <div className="flex flex-col items-center gap-3 p-12 text-center text-sm text-muted-foreground">
                        <SearchX aria-hidden="true" className="size-8" />
                        <p>
                            {t(
                                installed.length
                                    ? "No results found"
                                    : "No plugins installed",
                            )}
                        </p>
                        {installed.length > 0 && (
                            <Button
                                variant="outline"
                                onClick={() => {
                                    updateQuery("");
                                    updateFilter("all");
                                    searchInput.current?.focus();
                                }}
                            >
                                {t("Clear filters")}
                            </Button>
                        )}
                    </div>
                )}
                {selectedPlugins.length > 0 ? (
                    <BulkSelectionBar
                        count={selectedPlugins.length}
                        busy={Boolean(busy)}
                        onClear={() => setSelected([])}
                    >
                        {actions
                            .filter(
                                (action) =>
                                    bulkTargets[action].length > 0 &&
                                    (action === "remove"
                                        ? permissions.remove
                                        : permissions.edit),
                            )
                            .map((action) => (
                                <Button
                                    key={action}
                                    variant="outline"
                                    size="sm"
                                    className={
                                        action === "remove"
                                            ? "text-destructive hover:text-destructive"
                                            : undefined
                                    }
                                    disabled={Boolean(busy)}
                                    onClick={(event) => {
                                        actionReturnFocus.current =
                                            event.currentTarget;
                                        setBulkError("");
                                        setDialog({
                                            view: "bulk",
                                            action,
                                            plugins: bulkTargets[action],
                                        });
                                    }}
                                >
                                    {t(actionLabels[action])}
                                    {bulkTargets[action].length <
                                    selectedPlugins.length
                                        ? ` (${bulkTargets[action].length})`
                                        : ""}
                                </Button>
                            ))}
                    </BulkSelectionBar>
                ) : (
                    <p
                        role="status"
                        aria-atomic="true"
                        className="border-t px-4 py-3 text-sm text-muted-foreground"
                    >
                        {t(":count results", { count: visible.length })}
                    </p>
                )}
            </Card>
            <Dialog
                open={Boolean(dialog)}
                onOpenChange={(open) => {
                    if (!open && !dialogBusy) setDialog(null);
                }}
                title={
                    bulkDialog
                        ? t(bulkTitles[bulkDialog.action], {
                              count: bulkDialog.plugins.length,
                          })
                        : (details?.name ??
                          singleConfirmation?.plugin.name ??
                          "")
                }
                description={
                    bulkDialog
                        ? bulkDialog.action === "remove"
                            ? t(
                                  "Remove these plugins and their files permanently?",
                              )
                            : undefined
                        : singleConfirmation
                          ? t(
                                singleConfirmation.view === "remove"
                                    ? "Remove this plugin and its files permanently?"
                                    : "Change this plugin status?",
                            )
                          : undefined
                }
                size="sm"
                returnFocusRef={actionReturnFocus}
                initialFocusRef={cancelButton}
                closeDisabled={dialogBusy}
                footer={
                    confirmAction ? (
                        <>
                            <Button
                                ref={cancelButton}
                                variant="outline"
                                disabled={dialogBusy}
                                onClick={() => setDialog(null)}
                            >
                                {t("Cancel")}
                            </Button>
                            <Button
                                loading={dialogBusy}
                                variant={
                                    confirmAction === "remove"
                                        ? "destructive"
                                        : "default"
                                }
                                onClick={() => {
                                    if (bulkDialog)
                                        void performBulk(
                                            bulkDialog.action,
                                            bulkDialog.plugins,
                                        );
                                    else if (singleConfirmation)
                                        void perform(
                                            singleConfirmation.plugin,
                                            singleConfirmation.view,
                                        );
                                }}
                            >
                                {t(actionLabels[confirmAction])}
                            </Button>
                        </>
                    ) : (
                        <Button
                            ref={cancelButton}
                            variant="outline"
                            onClick={() => setDialog(null)}
                        >
                            {t("Close")}
                        </Button>
                    )
                }
            >
                {details && <PluginDetails plugin={details} />}
                {bulkDialog && (
                    <ul className="list-disc space-y-1 ps-5 text-sm">
                        {bulkDialog.plugins.map((plugin) => (
                            <li key={plugin.id}>{plugin.name}</li>
                        ))}
                    </ul>
                )}
                {dialogError && (
                    <p role="alert" className="text-sm text-destructive">
                        {dialogError}
                    </p>
                )}
            </Dialog>
        </AdminLayout>
    );
}
