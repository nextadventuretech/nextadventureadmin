export const metadata = {
  title: "Quản lý | Next Adventure",
  icons: { icon: "/nexa-mountain.png" },
};
export default function Layout({ children }) {
  return (
    <html lang="vi">
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  );
}
