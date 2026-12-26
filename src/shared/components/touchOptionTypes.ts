/**
 * @file touchOptionTypes.ts
 * @description Tipos compartidos para selectores táctiles de opción única y múltiple basados en
 * `TouchOptionField.vue` (`TouchSelect.vue` y `TouchMultiSelect.vue`).
 * @satisfies RF-06, RC-01, RC-02
 */

export interface TouchSelectOption {
  readonly value: string;
  readonly label: string;
  readonly description?: string;
  readonly searchText?: string;
}

export interface TouchOptionFieldBaseProps {
  readonly options: readonly TouchSelectOption[];
  readonly label: string;
  readonly placeholder?: string;
  readonly emptyMessage?: string;
  readonly disabled?: boolean;
  readonly id?: string;
  readonly hideLabel?: boolean;
  readonly ariaLabel?: string;
  readonly searchable?: boolean | 'auto';
  readonly searchPlaceholder?: string;
}
