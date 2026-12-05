export default function CheckoutLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="h-[100dvh] min-h-[100dvh] w-full min-w-0 overflow-x-hidden overflow-y-auto overscroll-y-contain [-webkit-overflow-scrolling:touch]"
      style={{
        background: '#f5f5f7',
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      }}
    >
      {children}
    </div>
  )
}
