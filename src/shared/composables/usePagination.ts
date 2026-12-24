/**
 * @file usePagination.ts
 * @description Composable reutilizable de paginación en cliente para formularios con múltiples
 * renglones, fichas de detalle y reportes cronológicos. Ajusta automáticamente la página actual
 * si la colección se reduce y evita duplicar lógica de paginación entre módulos.
 * @satisfies RC-01, RC-02
 */
import { type ComputedRef, type Ref, computed, ref, watch } from 'vue';

/** Estado y acciones retornadas por `usePagination`. */
export interface PaginationState<T> {
  readonly currentPage: Ref<number>;
  readonly totalPages: ComputedRef<number>;
  readonly paginatedItems: ComputedRef<readonly T[]>;
  readonly resetPage: () => void;
  readonly goToLastPage: () => void;
}

/**
 * Pagina de forma reactiva cualquier arreglo derivado sin perder el estado de los controles
 * indexados por llave (`id` / `variantId`) al navegar entre páginas.
 *
 * @param getItems - Getter reactivo con la colección completa (ya filtrada).
 * @param pageSize - Tamaño máximo de elementos visibles por página (`>= 1`).
 * @returns Estado reactivo listo para enlazar con `PaginationBar.vue`.
 * @satisfies RC-01, RC-02
 */
export function usePagination<T>(
  getItems: () => readonly T[],
  pageSize: number,
): PaginationState<T> {
  const safePageSize = Math.max(1, pageSize);
  const currentPage = ref(1);

  const totalPages = computed(() => Math.max(1, Math.ceil(getItems().length / safePageSize)));

  const paginatedItems = computed<readonly T[]>(() => {
    const start = (currentPage.value - 1) * safePageSize;
    return getItems().slice(start, start + safePageSize);
  });

  watch(totalPages, (pages) => {
    if (currentPage.value > pages) {
      currentPage.value = pages;
    }
  });

  function resetPage(): void {
    currentPage.value = 1;
  }

  function goToLastPage(): void {
    currentPage.value = totalPages.value;
  }

  return {
    currentPage,
    totalPages,
    paginatedItems,
    resetPage,
    goToLastPage,
  };
}
