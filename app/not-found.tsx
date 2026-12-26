import Link from "next/link";

export default function NotFound() {
  return (
    <main className="px-5 py-24 md:px-[7.8%]">
      <h1 className="text-4xl font-medium">Page not found</h1>
      <Link href="/" className="mt-6 inline-block text-lg underline underline-offset-4">Go to the studio</Link>
    </main>
  );
}
