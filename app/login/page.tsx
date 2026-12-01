import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BotIcon } from "lucide-react";

import { signIn } from "@/auth";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

async function authenticate(formData: FormData) {
  "use server";

  try {
    await signIn("credentials", {
      email: formData.get("email"),
      password: formData.get("password"),
      redirectTo: "/workspace",
    });
  } catch (error) {
    if (error instanceof AuthError) {
      redirect("/login?error=CredentialsSignin");
    }

    throw error;
  }
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/30 px-6 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-2">
          <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <BotIcon className="size-5" />
          </div>

          <div>
            <p className="font-heading font-semibold">
              Atlas Desk
            </p>
            <p className="text-xs text-muted-foreground">
              企业知识库助手
            </p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-xl">
              登录工作空间
            </CardTitle>
            <CardDescription>
              使用企业账号访问知识库和智能问答
            </CardDescription>
          </CardHeader>

          <CardContent>
            <Suspense fallback={null}>
              <LoginError searchParams={searchParams} />
            </Suspense>

            <form
              action={authenticate}
              className="space-y-4"
            >
              <div className="space-y-2">
                <Label htmlFor="email">
                  邮箱
                </Label>

                <Input
                  id="email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="name@company.com"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">
                  密码
                </Label>

                <Input
                  id="password"
                  name="password"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="current-password"
                />
              </div>

              <Button
                type="submit"
                className="w-full"
              >
                登录
              </Button>
            </form>
          </CardContent>
        </Card>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Atlas Desk · Private knowledge workspace
        </p>
      </div>
    </main>
  );
}

async function LoginError({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  if (!error) {
    return null;
  }

  return (
    <p
      role="alert"
      className="mb-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
    >
      邮箱或密码不正确
    </p>
  );
}