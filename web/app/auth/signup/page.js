import AuthCard from "../components/AuthCard";
import AuthForm from "../components/AuthForm";

export const metadata = { title: "Daftar Vendor | Makmur" };

export default function SignupPage() {
  return (
    <AuthCard>
      <AuthForm mode="signup" defaultRole="vendor" />
    </AuthCard>
  );
}
