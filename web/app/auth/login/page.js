import AuthCard from "../components/AuthCard";
import AuthForm from "../components/AuthForm";

export const metadata = { title: "Masuk | Makmur" };

export default function LoginPage() {
  return (
    <AuthCard>
      <AuthForm mode="login" />
    </AuthCard>
  );
}
