import Image from "next/image";
import logo from "../../public/rass-logo.png";

/** The RASS logo. Its alt text keeps the full name for screen readers. */
export function Logo({ className = "h-10 w-auto", priority = false }: { className?: string; priority?: boolean }) {
  return <Image src={logo} alt="RASS-DC" className={className} priority={priority} />;
}
