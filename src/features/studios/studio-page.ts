// What a design page offers to the page around it: see studios/README.md.
export interface StudioDesign { svg: string; widthMm: number; heightMm: number; texts: string[]; mirrored?: boolean; warning?: string }
export interface StudioPage {
  ready: Promise<void>;
  begin(options: Record<string, string>, wishes: object): Promise<void> | void;
  getState(): unknown;
  setState(state: unknown): void;
  useStyle(state: unknown, wishes: object): string;
  setLight?(color: string): void;
  exportDesign(): Promise<StudioDesign> | StudioDesign;
}
