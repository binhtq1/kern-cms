import { BulkSelectionBar } from "@admin/components/bulk-selection-bar";
import { Button } from "@admin/components/ui/button";
import { useAdminTranslation } from "@admin/lib/translate";
import type { Row } from "../lib/acl-types";

export function AclBulkActions({
    selected,
    canStatus,
    busy,
    rows,
    canChange,
    onAction,
    onClear,
}: {
    selected: number[];
    canStatus: boolean;
    busy: boolean;
    rows: Row[];
    canChange: boolean;
    onAction: (action: string) => void;
    onClear: () => void;
}) {
    const t = useAdminTranslation();
    const selectedRows = selected.map((id) =>
        rows.find((row) => row.id === id),
    );
    const canToggle = canStatus && selectedRows.every((row) => row?.can_status);
    const canDelete = selectedRows.every((row) => row?.delete_url);

    return (
        <BulkSelectionBar count={selected.length} busy={busy} onClear={onClear}>
            {canToggle &&
                ["activated", "deactivated"]
                    .filter((status) =>
                        selectedRows.some(
                            (row) =>
                                Boolean(row?.activated) !==
                                (status === "activated"),
                        ),
                    )
                    .map((status) => (
                        <Button
                            key={status}
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => onAction(status)}
                        >
                            {t(
                                status === "activated"
                                    ? "Activate"
                                    : "Deactivate",
                            )}
                        </Button>
                    ))}
            {canChange && selectedRows.every((row) => row?.can_change) && (
                <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => onAction("change")}
                >
                    {t("Change selected items")}
                </Button>
            )}
            {canDelete && (
                <Button
                    size="sm"
                    variant="outline"
                    className="text-destructive hover:text-destructive"
                    disabled={busy}
                    onClick={() => onAction("delete")}
                >
                    {t("Delete")}
                </Button>
            )}
        </BulkSelectionBar>
    );
}
