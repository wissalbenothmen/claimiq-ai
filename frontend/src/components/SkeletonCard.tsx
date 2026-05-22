/** Compat re-export — older imports referenced ./components/SkeletonCard. */
export { Skeleton, SkeletonCard } from './ui/Skeleton'

export function SkeletonRow() {
  return (
    <div className="flex items-center gap-4 py-3 border-b border-border">
      <div className="skeleton h-4 w-1/4" />
      <div className="skeleton h-4 w-1/3" />
      <div className="skeleton h-4 w-1/5" />
      <div className="skeleton h-6 rounded-full w-16 ml-auto" />
    </div>
  )
}
