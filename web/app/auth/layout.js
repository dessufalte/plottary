export const metadata = { title: "Masuk | Makmur" };

// Layout bertumpuk tidak boleh menulis <html>/<body> lagi: itu sudah urusan
// app/layout.js. Versi lama melakukannya dan membuat build Next.js mengeluh.
export default function AuthLayout({ children }) {
  return (
    <div
      className="grid min-h-dvh place-items-center p-4"
      style={{ background: "linear-gradient(180deg, #2E8B57 0%, #A9F0C5 100%)" }}
    >
      {children}
    </div>
  );
}
