import Link from "next/link";
import { Counter } from "@/components/conter";
export default function Home() {
  return (
    <main className="flex min-h-screen items-center justify-center">
      <div className="text-center">
        <h1 className="text-4xl font-bold">Atlas Desk</h1>
        <p className="mt-4 text-gray-500">客服知识库智能助手</p>
        <Link
          href="/login"
          className="mt-8 inline-block rounded-lg bg-blue-600 px-5 py-3 text-white hover:bg-blue-700"
        >
          进入登录页
        </Link>
        <Counter/>
      </div>
    </main>
  );
}