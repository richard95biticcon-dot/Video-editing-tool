/**
 * The design system. Import everything from '@/ui':
 *
 *   import { Button, Card, Field, Input, useToast } from '@/ui';
 *
 * Every component is documented at its definition and rendered in both themes at /dev/ui (development builds).
 */

// Actions
export { Button, IconButton } from './Button.tsx';
export type { ButtonProps, ButtonSize, ButtonVariant, IconButtonProps, IconButtonVariant } from './Button.tsx';

// Forms
export { Field, useFieldControl } from './Field.tsx';
export type { FieldProps } from './Field.tsx';
export { Input, PasswordInput, Select, Textarea, CONTROL_CLASSES } from './Input.tsx';
export type { InputProps, SelectOption, SelectProps, TextareaProps } from './Input.tsx';
export { Checkbox, RadioGroup, Switch } from './Choice.tsx';
export type { CheckboxProps, RadioGroupProps, RadioOption, SwitchProps } from './Choice.tsx';
export { SegmentedControl } from './SegmentedControl.tsx';
export type { SegmentedControlProps, SegmentOption } from './SegmentedControl.tsx';

// Surfaces and layout
export { Card, CardDescription, CardFooter, CardHeader, CardTitle } from './Card.tsx';
export type { CardPadding, CardProps, CardVariant } from './Card.tsx';
export { Divider, Kbd, PageHeader, Section, VisuallyHidden } from './Layout.tsx';
export type { PageHeaderProps, SectionProps } from './Layout.tsx';
export { Logo, LogoMark } from './Logo.tsx';
export { Portal, ThemeScope } from './ThemeScope.tsx';

// Data display
export { Badge, CountBadge, Tag } from './Badge.tsx';
export type { BadgeProps, TagProps, Tone } from './Badge.tsx';
export { Avatar, AvatarGroup, avatarColor } from './Avatar.tsx';
export type { AvatarProps, AvatarSize } from './Avatar.tsx';
export { ProgressBar, ProgressRing } from './Progress.tsx';
export type { ProgressBarProps, ProgressRingProps, ProgressTone } from './Progress.tsx';
export { CopyButton } from './CopyButton.tsx';
export { Markdown, preloadMarkdown } from './Markdown.tsx';
export type { MarkdownProps } from './Markdown.tsx';
export { Prose } from './Prose.tsx';
export { RelativeTime } from './RelativeTime.tsx';

// Navigation
export { NavTabs, Tab, TabList, TabPanel, Tabs } from './Tabs.tsx';
export { useScrollReveal } from './internal/hooks.ts';
export type { NavTabItem, TabsProps } from './Tabs.tsx';
export { LoadMore, Pagination, pageRange } from './Pagination.tsx';
export type { LoadMoreProps, PaginationProps } from './Pagination.tsx';

// Overlays
export { ConfirmDialog, Dialog, Sheet } from './Dialog.tsx';
export type { ConfirmDialogProps, DialogProps, SheetProps } from './Dialog.tsx';
export {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
} from './DropdownMenu.tsx';
export type { DropdownMenuItemProps, DropdownMenuProps } from './DropdownMenu.tsx';
export { Tooltip } from './Tooltip.tsx';
export { ToastProvider, useToast } from './Toast.tsx';
export type { ToastApi, ToastOptions, ToastVariant } from './Toast.tsx';

// Feedback and states
export { Alert } from './Alert.tsx';
export type { AlertProps, AlertTone } from './Alert.tsx';
export { PageLoader, Spinner } from './Spinner.tsx';
export { Skeleton, SkeletonGroup, SkeletonText } from './Skeleton.tsx';
export { EmptyState } from './EmptyState.tsx';
export type { EmptyStateProps, StateAction } from './EmptyState.tsx';
export { ErrorState } from './ErrorState.tsx';
export type { ErrorStateProps } from './ErrorState.tsx';
export { UpgradePrompt } from './UpgradePrompt.tsx';

// Formatting
export {
  formatCompactNumber,
  formatDate,
  formatDateTime,
  formatDuration,
  formatMoney,
  formatNumber,
  formatPercent,
  formatRelativeTime,
  formatShortRelativeTime,
  formatTime,
  initialsOf,
  pluralize,
} from './format.ts';
export type { DateInput } from './format.ts';

export { cn } from '@/lib/cn.ts';
