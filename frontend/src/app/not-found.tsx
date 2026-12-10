import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Brand } from "@/components/brand";
export default function NotFound() {
  return <main id="main-content" className="not-found"><div><Brand/><p>404</p><h1>Page not found.</h1><Link className="ui-button blue-button" href="/"><ArrowLeft size={16}/>Back to home</Link></div></main>;
}
