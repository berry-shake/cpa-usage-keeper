import type { CSSProperties, ReactNode } from 'react'
import { PaginationBar } from '@/components/ui/PaginationBar'
import styles from './CredentialSections.module.scss'
import { capitalize } from './credentialMetrics'
import { CREDENTIAL_PAGE_SIZE_OPTIONS } from './credentialViewModels'
import type { CredentialViewMode } from './credentialListPreferences'

type CredentialSectionStyle = CSSProperties

interface CredentialSectionShellProps {
  title: string
  viewMode: CredentialViewMode
  contentClassName: string
  titleHelp?: ReactNode
  titleExtra?: ReactNode
  actions?: ReactNode
  style?: CredentialSectionStyle
  children: ReactNode
}

export function CredentialSectionShell({ title, viewMode, contentClassName, titleHelp, titleExtra, actions, style, children }: CredentialSectionShellProps) {
  const heading = <h3 className={`${styles.credentialSectionTitle} keeper-card-title`}>{title}</h3>
  return (
    <section className={`${styles.credentialSectionCard} keeper-card-surface`} data-view-mode={viewMode} style={style}>
      <div className={styles.credentialSectionHeader}>
        <div className={styles.credentialSectionTitleBlock}>
          <div className={`${styles.credentialSectionTitleRow} keeper-card-title-track`}>
            {titleHelp ? <div className={styles.credentialSectionHeading}>{heading}{titleHelp}</div> : heading}
            {titleExtra}
          </div>
        </div>
        {actions && <div className={styles.credentialSectionActions}>{actions}</div>}
      </div>
      <div className={`${styles.credentialRows} ${contentClassName}`} data-view-mode={viewMode}>{children}</div>
    </section>
  )
}

interface CredentialTableHeaderProps {
  nameLabel: string
  totalRequestsLabel: string
  successRateLabel: string
  totalTokensLabel: string
  cacheReadRateLabel: string
  sideLabel: string
  rowClassName?: string
  metricsClassName?: string
}

export function CredentialTableHeader({ nameLabel, totalRequestsLabel, successRateLabel, totalTokensLabel, cacheReadRateLabel, sideLabel, rowClassName, metricsClassName }: CredentialTableHeaderProps) {
  return (
    <div className={rowClassName}>
      <span>{nameLabel}</span>
      <div className={metricsClassName}>
        <span>{totalRequestsLabel}</span>
        <span>{successRateLabel}</span>
        <span>{totalTokensLabel}</span>
        <span>{cacheReadRateLabel}</span>
      </div>
      <span>{sideLabel}</span>
    </div>
  )
}


export function CredentialBadge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'success' | 'warning' | 'danger' }) {
  return <span className={`${styles.credentialBadge} ${styles[`credentialBadge${capitalize(tone)}`]}`.trim()}>{children}</span>
}
export function CredentialPriorityBadge({ children }: { children: ReactNode }) {
  return <span className={styles.credentialPriorityBadge}>{children}</span>
}

export function CredentialsPagination({
  className,
  controlsClassName,
  page,
  total,
  totalPages,
  pageSize,
  sortValue,
  sortOptions,
  sortLabel,
  previousLabel,
  nextLabel,
  rowsPerPageLabel,
  onPageChange,
  onPageSizeChange,
  onSortChange,
}: {
  className?: string
  controlsClassName?: string
  page: number
  total?: number
  totalPages: number
  pageSize: number
  sortValue?: string
  sortOptions?: Array<{ value: string; label: string }>
  sortLabel?: string
  previousLabel: string
  nextLabel: string
  rowsPerPageLabel: string
  onPageChange: (page: number) => void
  onPageSizeChange: (pageSize: number) => void
  onSortChange?: (sort: string) => void
}) {
  return (
    <PaginationBar
      variant="bar"
      className={`${styles.credentialPagination} ${className ?? ''}`.trim()}
      controlsClassName={`${styles.credentialPaginationControls} ${controlsClassName ?? ''}`.trim()}
      page={page}
      total={total}
      totalPages={totalPages}
      pageSize={pageSize}
      pageSizeOptions={CREDENTIAL_PAGE_SIZE_OPTIONS}
      sortValue={sortValue}
      sortOptions={sortOptions}
      sortLabel={sortLabel}
      previousLabel={previousLabel}
      nextLabel={nextLabel}
      rowsPerPageLabel={rowsPerPageLabel}
      onPageChange={onPageChange}
      onPageSizeChange={onPageSizeChange}
      onSortChange={onSortChange}
      sortSizerAttributes={{ 'data-credential-pagination-sort-sizer': 'true' }}
    />
  )
}
