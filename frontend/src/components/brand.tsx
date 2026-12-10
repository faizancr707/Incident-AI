import Link from "next/link";

export function Brand({ href = "/" }: { href?: string }) {
  return <Link className="brand" href={href} aria-label="Incident AI home">
    <span className="brand-mark" aria-hidden="true"><i/><i/><i/></span>
    <span>Incident<span className="brand-ai">AI</span></span>
  </Link>;
}
