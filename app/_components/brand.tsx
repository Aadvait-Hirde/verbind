import Image from "next/image";
import Link from "next/link";

const whiteLogo = "/logos/vb-iwm-w-t.png";
const blackLogo = "/logos/vb-iwm-b-t.png";

export function Brand({ light = false }: { light?: boolean }) {
  return (
    <Link href="/" aria-label="Verbind home" className="brand">
      <Image
        src={light ? whiteLogo : blackLogo}
        width={2106}
        height={747}
        alt=""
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
    <span className={`brand-crop brand-crop-${type} ${className ?? ""}`} aria-hidden="true">
      <Image src={whiteLogo} width={2106} height={747} alt="" unoptimized />
    </span>
  );
}
