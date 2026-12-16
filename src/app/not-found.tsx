import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-8 text-center">
      <div className="eyebrow">Not found</div>
      <h1 className="page-title">This page does not exist or you do not have access.</h1>
      <Link href="/" className="btn-primary mt-4">Back to dashboard</Link>
    </main>
  );
}
