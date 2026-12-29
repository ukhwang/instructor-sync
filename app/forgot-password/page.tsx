import type { Metadata } from "next";
import { RequestResetForm } from "@/components/auth/PasswordForms";

export const metadata: Metadata = { title: "비밀번호 찾기 — 운동숙제" };

export default function ForgotPasswordPage() {
  return <RequestResetForm />;
}
