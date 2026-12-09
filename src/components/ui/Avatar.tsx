import { cn } from "@/lib/utils";

export function Avatar({
  image,
  initials,
  className,
}: {
  image: string | null;
  initials: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "bg-cat-slate flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-cover bg-center font-bold",
        className,
      )}
      style={
        image ? { backgroundImage: `url(${JSON.stringify(image)})` } : undefined
      }
    >
      {image ? null : initials}
    </span>
  );
}
