import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="border-b">
      <nav className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
        <Link href="/" className="font-bold">
          Atlas Desk
        </Link>

        <div className="flex gap-4 text-sm">
          <Link href="/">首页</Link>
          <Link href="/login">登录</Link>
        </div>
      </nav>
    </header>
  );
}