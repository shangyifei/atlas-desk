"use client";

import {
  BookOpenIcon,
  BotIcon,
  LayoutDashboardIcon,
  LogOutIcon,
  MessageSquareTextIcon,
  SettingsIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

import { signOutAction } from "@/lib/actions/auth";
import type { UserMembership } from "@/db/access/memberships";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ConversationRow } from "@/db/access/chat";
import { PlusIcon, MessageSquareIcon } from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarSeparator,
} from "@/components/ui/sidebar";

const roleLabels = {
  org_admin: "组织管理员",
  knowledge_admin: "知识管理员",
  support_agent: "客服专员",
} as const;

interface AppSidebarProps {
  orgSlug: string;
  orgName: string;
  userName: string;
  userEmail: string;
  memberships: UserMembership[];
  conversations: Array<{ id: string; title: string; timeLabel: string }>;
}

export function AppSidebar({
  orgSlug,
  orgName,
  userName,
  userEmail,
  memberships,
  conversations,
}: AppSidebarProps) {
  const pathname = usePathname();
  const basePath = `/w/${orgSlug}`;
  const searchParams = useSearchParams();
  const currentConversationId = searchParams.get("c");
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              render={<Link href={`${basePath}/dashboard`} />}
            >
              <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <BotIcon className="size-4" />
              </div>

              <div className="grid flex-1 leading-tight">
                <span className="font-heading font-semibold">Atlas Desk</span>
                <span className="truncate text-xs text-muted-foreground">
                  {orgName}
                </span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarSeparator />

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>工作空间</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={pathname === `${basePath}/dashboard`}
                  tooltip="工作台"
                  render={<Link href={`${basePath}/dashboard`} />}
                >
                  <LayoutDashboardIcon />
                  <span>工作台</span>
                </SidebarMenuButton>
              </SidebarMenuItem>

              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={pathname.startsWith(`${basePath}/knowledge`)}
                  tooltip="知识库"
                  render={<Link href={`${basePath}/knowledge`} />}
                >
                  <BookOpenIcon />
                  <span>知识库</span>
                </SidebarMenuButton>
              </SidebarMenuItem>

              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={pathname === `${basePath}/chat`}
                  tooltip="智能问答"
                  render={<Link href={`${basePath}/chat`} />}
                >
                  <MessageSquareTextIcon />
                  <span>智能问答</span>
                </SidebarMenuButton>
              </SidebarMenuItem>

              <SidebarMenuItem>
                <SidebarMenuButton disabled tooltip="阶段 3 开放">
                  <SettingsIcon />
                  <span>管理后台</span>
                </SidebarMenuButton>
                <SidebarMenuBadge>Soon</SidebarMenuBadge>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarSeparator />

        <SidebarGroup>
          <SidebarGroupLabel>切换组织</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {memberships.map((membership) => (
                <SidebarMenuItem key={membership.orgId}>
                  <SidebarMenuButton
                    isActive={membership.orgSlug === orgSlug}
                    tooltip={membership.orgName}
                    render={
                      <Link href={`/w/${membership.orgSlug}/dashboard`} />
                    }
                  >
                    <span className="flex size-5 items-center justify-center rounded border text-[10px]">
                      {membership.orgName.slice(0, 1)}
                    </span>

                    <span className="flex-1 truncate">
                      {membership.orgName}
                    </span>

                    {membership.orgSlug === orgSlug ? (
                      <Badge variant="secondary">当前</Badge>
                    ) : null}
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>最近会话</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={
                    pathname === `${basePath}/chat` && !currentConversationId
                  }
                  render={<Link href={`${basePath}/chat`} />}
                  tooltip="新对话"
                >
                  <PlusIcon />
                  <span>新对话</span>
                </SidebarMenuButton>
              </SidebarMenuItem>

              {conversations.map((conversation) => (
                <SidebarMenuItem key={conversation.id}>
                  <SidebarMenuButton
                    isActive={currentConversationId === conversation.id}
                    tooltip={conversation.title ?? "未命名对话"}
                    render={
                      <Link href={`${basePath}/chat?c=${conversation.id}`} />
                    }
                  >
                    <MessageSquareIcon />
                    <span className="flex-1 truncate">
                      {conversation.title}
                    </span>
                    <span className="shrink-0 text-[10px] text-muted-foreground">
                      {conversation.timeLabel}
                    </span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <div className="flex items-center gap-2 px-2 py-2">
              <Avatar size="sm">
                <AvatarFallback>
                  {userName.slice(0, 1).toUpperCase()}
                </AvatarFallback>
              </Avatar>

              <div className="grid min-w-0 flex-1 leading-tight">
                <span className="truncate text-sm font-medium">{userName}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {userEmail}
                </span>
              </div>
            </div>
          </SidebarMenuItem>

          <SidebarMenuItem>
            <form action={signOutAction}>
              <Button
                type="submit"
                variant="ghost"
                size="sm"
                className="w-full justify-start"
              >
                <LogOutIcon />
                退出登录
              </Button>
            </form>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}
