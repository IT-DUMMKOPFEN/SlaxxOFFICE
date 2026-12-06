export interface MenuEntry {
  label: string;
  icon?: string;
  kbd?: string;
  action?: () => void;
  checked?: boolean;
  disabled?: boolean;
  sub?: MenuItem[];
  hint?: string;
}
export type MenuItem = MenuEntry | 'sep';
