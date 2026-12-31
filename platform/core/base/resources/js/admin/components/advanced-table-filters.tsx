import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Select } from "./ui/select";
import type {
    RegisteredField,
    RegisteredFilter,
} from "./registered-table-controls";
import { useAdminTranslation } from "@admin/lib/translate";
import type { router } from "@inertiajs/react";
import * as Popover from "@radix-ui/react-popover";
import { Funnel, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactElement } from "react";

const operatorLabels: Record<string, string> = {
    like: "Contains",
    "=": "Equals",
    ">=": "On or after",
    "<=": "On or before",
};
const maxFilters = 10;
const emptyFilters: RegisteredFilter[] = [];

export type AdvancedFilterVisitOptions = Pick<
    NonNullable<Parameters<typeof router.get>[2]>,
    "errorBag" | "onSuccess" | "onError"
>;

function FilterPopover({
    fields,
    initial,
    title,
    loading,
    onApply,
    children,
}: {
    fields: RegisteredField[];
    initial: RegisteredFilter;
    title: string;
    loading: boolean;
    onApply: (
        filter: RegisteredFilter,
        options: AdvancedFilterVisitOptions,
    ) => void;
    children: ReactElement;
}) {
    const t = useAdminTranslation();
    const id = useId();
    const [open, setOpen] = useState(false);
    const [draft, setDraft] = useState(initial);
    const [error, setError] = useState("");
    const field = fields.find((item) => item.name === draft.field);
    const canApply = Boolean(field && draft.value.trim());

    return (
        <Popover.Root
            open={open}
            onOpenChange={(next) => {
                if (loading) return;
                if (next) {
                    setDraft(initial);
                    setError("");
                }
                setOpen(next);
            }}
        >
            <Popover.Trigger asChild>{children}</Popover.Trigger>
            <Popover.Portal>
                <Popover.Content
                    aria-labelledby={`${id}-title`}
                    align="start"
                    sideOffset={6}
                    collisionPadding={12}
                    className="z-50 max-h-[var(--radix-popover-content-available-height)] w-80 max-w-[var(--radix-popover-content-available-width)] overflow-y-auto overscroll-contain rounded-lg border bg-popover p-4 text-popover-foreground shadow-md"
                >
                    <form
                        className="space-y-3"
                        onSubmit={(event) => {
                            event.preventDefault();
                            // The portal still bubbles React events to the search form.
                            event.stopPropagation();
                            if (!canApply || loading) return;
                            setError("");
                            onApply(draft, {
                                errorBag: "tableFilter",
                                onSuccess: () => setOpen(false),
                                onError: (errors) =>
                                    setError(Object.values(errors).join(" ")),
                            });
                        }}
                    >
                        <p id={`${id}-title`} className="text-sm font-semibold">
                            {title}
                        </p>
                        <fieldset disabled={loading} className="grid gap-3">
                            <div className="grid gap-1.5">
                                <label
                                    htmlFor={`${id}-field`}
                                    className="text-sm font-medium"
                                >
                                    {t("Filter field")}
                                </label>
                                <Select
                                    id={`${id}-field`}
                                    value={draft.field}
                                    onValueChange={(name) =>
                                        setDraft({
                                            field: name,
                                            operator:
                                                fields.find(
                                                    (item) =>
                                                        item.name === name,
                                                )?.operators[0] ?? "=",
                                            value: "",
                                        })
                                    }
                                >
                                    {fields.map((item) => (
                                        <option
                                            key={item.name}
                                            value={item.name}
                                        >
                                            {item.label}
                                        </option>
                                    ))}
                                </Select>
                            </div>
                            <div className="grid gap-1.5">
                                <label
                                    htmlFor={`${id}-operator`}
                                    className="text-sm font-medium"
                                >
                                    {t("Operator")}
                                </label>
                                <Select
                                    id={`${id}-operator`}
                                    value={draft.operator}
                                    onValueChange={(operator) =>
                                        setDraft({ ...draft, operator })
                                    }
                                >
                                    {field?.operators.map((operator) => (
                                        <option key={operator} value={operator}>
                                            {t(
                                                operatorLabels[operator] ??
                                                    operator,
                                            )}
                                        </option>
                                    ))}
                                </Select>
                            </div>
                            <div className="grid gap-1.5">
                                <label
                                    htmlFor={`${id}-value`}
                                    className="text-sm font-medium"
                                >
                                    {t("Filter value")}
                                </label>
                                {field?.type === "select" ? (
                                    <Select
                                        id={`${id}-value`}
                                        value={draft.value}
                                        onValueChange={(value) =>
                                            setDraft({ ...draft, value })
                                        }
                                    >
                                        {!field.choices.some(
                                            (choice) => choice.value === "",
                                        ) && (
                                            <option value="">
                                                {t("Select")}
                                            </option>
                                        )}
                                        {field.choices.map((choice) => (
                                            <option
                                                key={choice.value}
                                                value={choice.value}
                                            >
                                                {choice.label}
                                            </option>
                                        ))}
                                    </Select>
                                ) : (
                                    <Input
                                        id={`${id}-value`}
                                        type={
                                            field?.type === "date"
                                                ? "date"
                                                : "text"
                                        }
                                        value={draft.value}
                                        maxLength={255}
                                        required
                                        onChange={(event) =>
                                            setDraft({
                                                ...draft,
                                                value: event.target.value,
                                            })
                                        }
                                    />
                                )}
                            </div>
                        </fieldset>
                        {error && (
                            <p
                                role="alert"
                                className="text-sm text-destructive"
                            >
                                {error}
                            </p>
                        )}
                        <div className="flex flex-wrap justify-end gap-2">
                            <Popover.Close asChild>
                                <Button variant="ghost" disabled={loading}>
                                    {t("Cancel")}
                                </Button>
                            </Popover.Close>
                            <Button
                                type="submit"
                                disabled={!canApply}
                                loading={loading}
                            >
                                {t("Apply filter")}
                            </Button>
                        </div>
                    </form>
                </Popover.Content>
            </Popover.Portal>
        </Popover.Root>
    );
}

export function AdvancedTableFilters({
    fields,
    filters = emptyFilters,
    loading,
    onApply,
}: {
    fields: RegisteredField[];
    filters?: RegisteredFilter[];
    loading: boolean;
    onApply: (
        filters: RegisteredFilter[],
        options?: AdvancedFilterVisitOptions,
    ) => void;
}) {
    const t = useAdminTranslation();
    const addButton = useRef<HTMLButtonElement>(null);
    const chipList = useRef<HTMLDivElement>(null);
    const nextFocus = useRef<number | null>(null);

    useEffect(() => {
        const index = nextFocus.current;
        if (loading || index === null) return;
        const frame = requestAnimationFrame(() => {
            nextFocus.current = null;
            const chips =
                chipList.current?.querySelectorAll<HTMLButtonElement>(
                    "[data-filter-chip]",
                );
            const target =
                chips?.[Math.min(index, chips.length - 1)] ?? addButton.current;
            target?.focus();
        });
        return () => cancelAnimationFrame(frame);
    }, [filters, loading]);

    const firstField = fields[0];
    if (!firstField) return null;

    return (
        <>
            <FilterPopover
                fields={fields}
                initial={{
                    field: firstField.name,
                    operator: firstField.operators[0] ?? "=",
                    value: "",
                }}
                title={t("Add filter")}
                loading={loading}
                onApply={(filter, options) =>
                    onApply([...filters, filter], {
                        ...options,
                        onSuccess: (page) => {
                            if (filters.length + 1 === maxFilters)
                                nextFocus.current = filters.length;
                            return options.onSuccess?.(page);
                        },
                    })
                }
            >
                <Button
                    variant="outline"
                    ref={addButton}
                    disabled={loading || filters.length >= maxFilters}
                >
                    <Funnel aria-hidden="true" />
                    {t("Add filter")}
                </Button>
            </FilterPopover>
            <span role="status" aria-atomic="true" className="sr-only">
                {t("Applied advanced filters: :count", {
                    count: filters.length,
                })}
            </span>
            {filters.length > 0 && (
                <div
                    ref={chipList}
                    role="group"
                    aria-label={t("Advanced filters")}
                    className="order-last flex min-w-0 basis-full items-center gap-2 overflow-x-auto p-0.5"
                >
                    {filters.map((filter, index) => {
                        const field = fields.find(
                            (item) => item.name === filter.field,
                        );
                        const value =
                            field?.choices.find(
                                (choice) => choice.value === filter.value,
                            )?.label ?? filter.value;
                        const label = field?.label ?? filter.field;
                        const operator = t(
                            operatorLabels[filter.operator] ?? filter.operator,
                        );
                        const description = `${label} ${operator} ${value}`;

                        return (
                            <div
                                key={JSON.stringify([
                                    index,
                                    filter.field,
                                    filter.operator,
                                    filter.value,
                                ])}
                                className="inline-flex shrink-0 rounded-md border bg-muted/40"
                            >
                                <FilterPopover
                                    fields={fields}
                                    initial={filter}
                                    title={t("Edit filter")}
                                    loading={loading}
                                    onApply={(next, options) =>
                                        onApply(
                                            filters.map((item, i) =>
                                                i === index ? next : item,
                                            ),
                                            {
                                                ...options,
                                                onSuccess: (page) => {
                                                    nextFocus.current = index;
                                                    return options.onSuccess?.(
                                                        page,
                                                    );
                                                },
                                            },
                                        )
                                    }
                                >
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="max-w-56 rounded-e-none px-2.5"
                                        title={description}
                                        aria-label={t("Edit filter: :filter", {
                                            filter: description,
                                        })}
                                        data-filter-chip
                                        disabled={loading}
                                    >
                                        <span className="truncate">
                                            <span className="font-semibold">
                                                {label}
                                            </span>{" "}
                                            <span className="text-muted-foreground">
                                                {operator}
                                            </span>{" "}
                                            {value}
                                        </span>
                                    </Button>
                                </FilterPopover>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="rounded-s-none text-muted-foreground sm:size-8"
                                    aria-label={t("Remove filter: :filter", {
                                        filter: description,
                                    })}
                                    disabled={loading}
                                    onClick={() =>
                                        onApply(
                                            filters.filter(
                                                (_, i) => i !== index,
                                            ),
                                            {
                                                onSuccess: () => {
                                                    nextFocus.current = index;
                                                },
                                            },
                                        )
                                    }
                                >
                                    <X
                                        className="size-3.5"
                                        aria-hidden="true"
                                    />
                                </Button>
                            </div>
                        );
                    })}
                </div>
            )}
        </>
    );
}
