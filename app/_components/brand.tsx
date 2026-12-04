import Image from "next/image";
import Link from "next/link";

const brandAssets = "/brand";
export const partnerAssets = "/partners";

export function Brand({ light = false, href = "/" }: { light?: boolean; href?: string }) {
  return (
    <Link href={href} aria-label={href === "/workspace" ? "Verbind workspace" : "Verbind home"} className="brand">
      <Image
        src={`${brandAssets}/logo-lockup-${light ? "white" : "black"}.png`}
        width={1524}
        height={406}
        alt=""
        loading="eager"
        unoptimized
      />
    </Link>
  );
}

export function BrandImage({
  type,
  tone = "white",
  className,
}: {
  type: "mark" | "wordmark";
  tone?: "white" | "black";
  className?: string;
}) {
  const extension = type === "wordmark" ? "svg" : "png";
  return (
    <Image src={`${brandAssets}/logo-${type}-${tone}.${extension}`} width={type === "mark" ? 353 : 1034}
      height={type === "mark" ? 406 : 145} className={className} alt="" unoptimized />
  );
}
