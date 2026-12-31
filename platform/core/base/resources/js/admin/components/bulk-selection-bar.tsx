import { Button } from "@admin/components/ui/button";
import { Dialog } from "@admin/components/ui/dialog";
import { useAdminTranslation } from "@admin/lib/translate";
import { Pencil, X } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";

export function BulkSelectionBar({
    count,
    busy,
    onClear,
    children,
}: {
    count: number;
    busy?: boolean;
    onClear: () => void;
    children: ReactNode;
}) {
    const t = useAdminTranslation();

    if (!count) return null;

    return (
        <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-b-lg border-t bg-card px-4 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
            <p role="status" aria-atomic="true" className="text-sm font-medium">
                {t(":count selected", { count })}
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
                {children}
                <Button
                    variant="ghost"
                    size="sm"
                    className="w-11 px-0 sm:w-auto sm:px-3"
                    aria-label={t("Clear selection")}
                    title={t("Clear selection")}
                    disabled={busy}
                    onClick={(event) => {
                        const card =
                            event.currentTarget.closest("[data-slot=card]");
                        const footerTop =
                            event.currentTarget.getBoundingClientRect().top;
                        const checkboxes = Array.from(
                            card?.querySelectorAll<HTMLButtonElement>(
                                "[data-slot=checkbox]:enabled",
                            ) ?? [],
                        );
                        const visibleCheckbox = checkboxes
                            .reverse()
                            .find((checkbox) => {
                                const { top, bottom, height } =
                                    checkbox.getBoundingClientRect();
                                return (
                                    height > 0 &&
                                    top >= 0 &&
                                    bottom <= footerTop
                                );
                            });
                        const selectAll = checkboxes.find(
                            (checkbox) =>
                                checkbox.hasAttribute("data-bulk-select-all") &&
                                checkbox.getClientRects().length,
                        );
                        onClear();
                        (visibleCheckbox ?? selectAll)?.focus({
                            preventScroll: true,
                        });
                    }}
                >
                    <X aria-hidden="true" />
                    <span className="hidden sm:inline">
                        {t("Clear selection")}
                    </span>
                </Button>
            </div>
        </div>
    );
}

export function BulkEditAction({
    count,
    busy,
    children,
    error,
}: {
    count: number;
    busy: boolean;
    children: ReactNode;
    error?: string;
}) {
    const t = useAdminTranslation();
    const [open, setOpen] = useState(false);
    const trigger = useRef<HTMLButtonElement>(null);

    return (
        <>
            <Button
                ref={trigger}
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => setOpen(true)}
            >
                <Pencil aria-hidden="true" />
                {t("Change selected items")}
            </Button>
            <Dialog
                open={open}
                onOpenChange={(next) => {
                    if (!busy) setOpen(next);
                }}
                size="sm"
                closeDisabled={busy}
                title={t("Change selected items")}
                description={t(":count selected", { count })}
                returnFocusRef={trigger}
            >
                <div className="space-y-4">{children}</div>
                {error && (
                    <p role="alert" className="mt-3 text-sm text-destructive">
                        {error}
                    </p>
                )}
            </Dialog>
        </>
    );
}
