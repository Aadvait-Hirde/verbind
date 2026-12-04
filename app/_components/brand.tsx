import Image from "next/image";
import Link from "next/link";

const brandAssets = "/brand";
export const partnerAssets = "/partners";

export function Brand({ light = false }: { light?: boolean }) {
  return (
    <Link href="/" aria-label="Verbind home" className="brand">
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
  className,
}: {
  type: "mark" | "wordmark";
  className?: string;
}) {
  return (
    <Image src={`${brandAssets}/logo-${type}-white.png`} width={type === "mark" ? 353 : 1034}
      height={type === "mark" ? 406 : 145} className={className} alt="" unoptimized />
  );
}
