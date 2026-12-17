import "../public/mobile-form.css";

export const metadata = {
  title: "Quản lý | Next Adventure",
  manifest: "/manage.webmanifest",
  icons: {
    icon: "/nexa-mountain.png",
    apple: { url: "/nexa-app-180.png", sizes: "180x180", type: "image/png" },
  },
  appleWebApp: { capable: true, title: "Next Adventure" },
};
export default function Layout({ children }) {
  return (
    <html lang="vi">
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  );
}
