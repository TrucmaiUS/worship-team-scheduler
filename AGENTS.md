<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Worship Team Management Web

Ứng dụng Music Ministry dùng Next.js App Router, React, TypeScript, Tailwind CSS 4 và PostgreSQL. UI tiếng Anh, dùng các màu brand trong `app/globals.css`, viền đen, bóng lệch và tiêu đề Oswald. Tra phiên bản đang cài trong `package.json` và lockfile. Khi bắt đầu, xem `git status -sb`, `git branch -avv` và `git log -5 --oneline`. Nhánh mặc định lúc viết là `master` theo dõi `origin/master`. Xác định lại nhánh đích trước khi push. Giữ riêng thay đổi và file có sẵn của người dùng.

## Luồng chính

- `middleware.ts` bảo vệ route. `lib/auth.ts` đọc cookie JWT `auth-token`. Kiểm tra lại session và quyền ADMIN bên trong từng server action quản trị. `lib/db.ts` dùng pool pg với DATABASE_URL. Đọc tên biến môi trường từ code, giữ bí mật giá trị trong .env.local.
- `/admin` lấy services, users, registrations, schedule_snapshots trong `app/admin/page.tsx`. `AdminDashboardClient.tsx` quản lý lịch, bảng, thành viên và phân công. Tạo event qua `components/admin/AddEventButton.tsx` → `app/actions/admin.ts`. Sửa, xóa, phân công, freeze và undo qua `app/admin/actions.ts`. Dùng truy vấn có tham số và revalidate các route liên quan sau khi ghi.
- Event trong UI là một dòng services. Ngày là chuỗi YYYY-MM-DD, giờ là HH:mm. Registrations liên kết service_id với user_id hoặc guest_name, có team SOUND, SINGER, MUSICIAN và role_detail. Giữ kiểm tra trùng vị trí khi admin phân công và khi thành viên tự đăng ký. Thứ tự hiển thị ở `lib/rosterOrder.ts`.
- `/schedule` dùng `app/schedule/page.tsx` và `ClientSchedule.tsx`, thao tác đăng ký ở `app/actions/schedule.ts`. Upcoming chỉ lấy khoảng 30 ngày và lọc tiêu đề Vietnamese Service, Combine. Lịch tháng và bảng dùng danh sách cả tháng. `/profile` có truy vấn lịch sử riêng.
- Table View hiển thị FINAL theo dữ liệu hiện hành. Freeze lưu bản sao JSONB theo tháng vào schedule_snapshots cho Members’ Votes. Khi có bản sao, thành viên chỉ xem lịch tháng đó. Đăng ký, đổi vai trò và hủy đều bị khóa theo tháng của event. Undo xóa bản sao và mở lại đăng ký. Khi thêm thuộc tính event, kiểm tra cả SELECT trong adminFreezeMonthSnapshot và dữ liệu cũ thiếu thuộc tính đó.
- Màu tùy chọn nằm ở services.color. NULL dùng mặc định. Tên màu lưu trong DB phải khớp `lib/eventColors.ts`. `components/admin/EventColorPicker.tsx` dùng chung cho Add và Edit. Kiểm tra thẻ admin, bảng, lịch tháng, dấu đăng ký và lịch sử sau khi đổi màu.

## Chạy và kiểm tra

- Dùng npm với package-lock.json. `npm run dev` chạy web. Kiểm tra `npx tsc --noEmit`, `git diff --check` và thử giao diện theo vai trò. `next.config.ts` cho phép build bỏ qua lỗi TypeScript. Xem script hiện có trong package.json.
- Dùng DB thử nghiệm cho dữ liệu mẫu. Xem đích DATABASE_URL trước khi chạy migration. Các lệnh nâng cấp trên schema có sẵn là `npm run migrate:admin-features`, `npm run migrate:monthly-snapshots` và `npm run migrate:event-colors`. Chạy migration màu trước khi triển khai mã đọc/ghi services.color. Các script seed và xóa dữ liệu cần được xem xét riêng.
- Chụp màn hình bằng dữ liệu mẫu khi người dùng muốn duyệt giao diện trước khi push. Ghi rõ môi trường kiểm thử và trạng thái migration khi bàn giao.
