import { Field } from "./field";
import { Select } from "./ui/select";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { useAdminTranslation } from "@admin/lib/translate";
import type { Option } from "@admin/types";
export type RegisteredFilter = {
    field: string;
    operator: string;
    value: string;
};
export type RegisteredField = {
    name: string;
    label: string;
    type: string;
    choices: Option[];
    operators: string[];
    editable: boolean;
};
export function RegisteredBulkChange({
    fields,
    name,
    value,
    onNameChange,
    onValueChange,
    onApply,
    busy,
}: {
    fields: RegisteredField[];
    name: string;
    value: string;
    onNameChange: (name: string) => void;
    onValueChange: (value: string) => void;
    onApply?: () => void;
    busy: boolean;
}) {
    const t = useAdminTranslation();
    const field = fields.find((field) => field.name === name);
    const editable = fields.filter(
        (field) => field.editable && field.name !== "status",
    );
    if (!editable.length) return null;
    return (
        <>
            <Field label={t("Bulk change field")}>
                {(id) => (
                    <Select
                        id={id}
                        value={name}
                        disabled={busy}
                        onValueChange={(value) => {
                            onNameChange(value);
                            onValueChange("");
                        }}
                        containerClassName="w-full"
                    >
                        <option value="">{t("Choose field")}</option>
                        {editable.map((field) => (
                            <option key={field.name} value={field.name}>
                                {field.label}
                            </option>
                        ))}
                    </Select>
                )}
            </Field>
            {field && (
                <Field label={field.label}>
                    {(id) =>
                        field.type === "select" ? (
                            <Select
                                id={id}
                                value={value}
                                disabled={busy}
                                onValueChange={onValueChange}
                                className="w-full"
                            >
                                {!field.choices.some(
                                    (choice) => choice.value === "",
                                ) && <option value="">{t("Select")}</option>}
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
                                id={id}
                                type={field.type}
                                value={value}
                                disabled={busy}
                                onChange={(event) =>
                                    onValueChange(event.target.value)
                                }
                                className="w-full"
                            />
                        )
                    }
                </Field>
            )}
            {onApply && (
                <Button
                    variant="outline"
                    size="sm"
                    disabled={busy || !field || !value}
                    onClick={onApply}
                >
                    {t("Apply change")}
                </Button>
            )}
        </>
    );
}
