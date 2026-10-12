import { renderAppIcon } from "@/lib/appIcon";

// iOS "홈 화면에 추가" icon (Next adds the <link rel="apple-touch-icon">).
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return renderAppIcon(180);
}
