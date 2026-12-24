import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

export type ToastTone = "success" | "error" | "info";

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone: ToastTone;
}

export interface UiState {
  sidebarOpen: boolean;
  sidebarCollapsed: boolean;
  commandOpen: boolean;
  selectedEmailIds: string[];
  toasts: ToastMessage[];
}

const initialState: UiState = {
  sidebarOpen: false,
  sidebarCollapsed: false,
  commandOpen: false,
  selectedEmailIds: [],
  toasts: [],
};

const uiSlice = createSlice({
  name: "ui",
  initialState,
  reducers: {
    toggleSidebar(state) {
      state.sidebarOpen = !state.sidebarOpen;
    },
    setSidebarOpen(state, action: PayloadAction<boolean>) {
      state.sidebarOpen = action.payload;
    },
    setSidebarCollapsed(state, action: PayloadAction<boolean>) {
      state.sidebarCollapsed = action.payload;
    },
    toggleSidebarCollapsed(state) {
      state.sidebarCollapsed = !state.sidebarCollapsed;
    },
    setCommandOpen(state, action: PayloadAction<boolean>) {
      state.commandOpen = action.payload;
    },
    setSelectedEmailIds(state, action: PayloadAction<string[]>) {
      state.selectedEmailIds = action.payload;
    },
    toggleEmailSelection(state, action: PayloadAction<string>) {
      const id = action.payload;
      state.selectedEmailIds = state.selectedEmailIds.includes(id)
        ? state.selectedEmailIds.filter((value) => value !== id)
        : [...state.selectedEmailIds, id];
    },
    clearEmailSelection(state) {
      state.selectedEmailIds = [];
    },
    pushToast: {
      reducer(state, action: PayloadAction<ToastMessage>) {
        state.toasts.push(action.payload);
      },
      prepare(input: Omit<ToastMessage, "id">) {
        return { payload: { ...input, id: crypto.randomUUID() } };
      },
    },
    dismissToast(state, action: PayloadAction<string>) {
      state.toasts = state.toasts.filter((toast) => toast.id !== action.payload);
    },
  },
});

export const {
  toggleSidebar,
  setSidebarOpen,
  setSidebarCollapsed,
  toggleSidebarCollapsed,
  setCommandOpen,
  setSelectedEmailIds,
  toggleEmailSelection,
  clearEmailSelection,
  pushToast,
  dismissToast,
} = uiSlice.actions;

export const uiReducer = uiSlice.reducer;
