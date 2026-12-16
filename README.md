# Code Dream Class (CDC)

App học sinh vào lớp online của Code Dream: trong giờ học máy chỉ mở **Google Meet, CDOJ và IDE**, mọi hoạt động
(vào lớp, vi phạm, mất kết nối…) gửi về **API Quản lý trung tâm (QLTT)** để giáo viên và admin trực theo dõi.

CDC **không có backend riêng**:

| Phần | Ở đâu |
| --- | --- |
| App học sinh (Windows / macOS / Linux) | `code-dream-class/student-app` — Electron + TypeScript + React |
| API lưu dữ liệu giám sát | `module-khamdoan/backend` — nhóm `/api/cdc/*` (bảng `cdc_*`, migration `0019_cdc_giam_sat_lop`) |
| Màn hình GV / admin trực | `module-khamdoan/frontend` — `/qltt/giam-sat`, `/qltt/giam-sat/:buoiHocId`, `/qltt/truc`, `/qltt/cdc-cau-hinh` |
| Chế độ giáo viên trong app | `student-app` — nút "Đăng nhập giáo viên": lớp của tôi, duyệt em xin vào lớp, giám sát buổi, điểm danh, cửa sổ nổi trên Meet. Gọi thẳng `/api/cdc/lop_cua_toi/*` + `/api/cdc/buoi/*` bằng tài khoản QLTT (`src/main/giaoVien.ts`, `src/renderer/src/giaoVien/`) |

Chi tiết luồng và API: [docs/KIEN_TRUC.md](docs/KIEN_TRUC.md).

## Chạy app học sinh khi phát triển

```bash
cd student-app
npm install
npm run dev          # --khong-khoa: không khoá máy, dùng để làm giao diện
npm run dev:khoa     # khoá thật (cẩn thận: thoát bằng mã thoát / mã khẩn cấp)
```

`config.json` chọn server: `apiBaseUrl` (mặc định `https://apiql.codedream.edu.vn`), `cdojUrl`, `nhipGiay`.
Chạy QLTT local thì đổi `apiBaseUrl` thành `https://classapi.codedream.edu.vn`.

## Đóng gói

Mỗi bộ cài build trên đúng hệ điều hành đó (hoặc CI có runner Windows / macOS / Linux):

```bash
npm run dist:win     # Windows: cần .NET SDK để build native/windows/CdcAgent -> resources/windows/CdcAgent.exe
npm run dist:mac     # macOS: .dmg (ký + notarize để Gatekeeper không chặn)
npm run dist:linux   # AppImage + .deb
```

## Khoá máy trên từng hệ điều hành

| | Windows | macOS | Linux |
| --- | --- | --- | --- |
| Toàn màn hình, luôn ở trên | kiosk Electron | kiosk Electron (ẩn Dock/menu, tắt Cmd+Tab, Force Quit) | kiosk Electron |
| Chặn phím hệ thống | `CdcAgent.exe`: hook bàn phím (Win, Alt+Tab, Alt+Esc, Ctrl+Esc, Ctrl+Shift+Esc, Alt+F4), ẩn taskbar | presentation options của kiosk | tắt phím tắt GNOME/Cinnamon qua `gsettings`, khôi phục khi xong |
| Đóng app bị cấm | Toolhelp (agent) + `taskkill` | `ps` + SIGKILL | `/proc` + SIGKILL |
| Giữ cửa sổ trước là CDC/IDE | agent (`GetForegroundWindow`) | `lsappinfo` (không cần quyền) | `xdotool` (X11) |
| USB | phát hiện + Eject | `/Volumes` + `diskutil eject` | `lsblk` + `udisksctl` |
| Lưu bài ngoài thư mục → khoá IDE | ✓ | ✓ | ✓ |

Giới hạn đã biết:

- **Ctrl+Alt+Del** (Windows) không chặn được bằng phần mềm thường; Task Manager mở ra sẽ bị đóng ngay và ghi vi phạm.
- **Linux Wayland** không cho app biết cửa sổ đang ở trước → phần “giữ cửa sổ trước” tắt, các phần khác vẫn chạy.
  Máy học nên dùng phiên X11 và cài `xdotool`, `udisks2`. KDE chưa có bước tắt phím tắt.
- Khi em mở IDE, cửa sổ CDC lùi xuống và hiện **thanh nổi “← Về lớp học”**; lúc đó chỉ CDC, IDE và chương trình em
  chạy được đứng trước, mở app khác sẽ bị kéo về lớp.
- Google có thể chặn **đăng nhập tài khoản Google** trong trình duyệt nhúng; học sinh vào Meet bằng tên khách
  (dòng tên app gợi ý). Phòng Meet của lớp cần cho phép khách xin vào.
- App đọc giao diện Meet trong webview (`src/main/giamSatMeet.ts`) để biết em ở phòng chờ / đã vào / đã rời và tên
  em gõ. Google đổi giao diện Meet thì sửa `SCRIPT_DOC_MEET`; không đọc được thì app im lặng và điểm danh
  quay về tính theo giờ vào CDC.

## Chạy ngầm và nhắc lịch học

- Sau khi kích hoạt, app tự chạy khi mở máy (`--nen`) và nằm ở **khay hệ thống** như Unikey; đóng cửa sổ chỉ thu
  xuống khay. Menu khay: buổi tới, mở app, xem lịch học, cập nhật lịch, bật/tắt nhắc lịch và tự chạy, thoát
  (không thoát được khi đang trong giờ học).
- Lịch (14 ngày đã học + 30 ngày tới) lấy từ `GET /lich_hoc`, lưu mã hoá trên máy (`lich.dat`) để mất mạng vẫn
  nhắc được. Cập nhật khi mở máy, khi máy ngủ dậy / mở khoá màn hình, khi sang ngày mới và mỗi 3 giờ.
- Nhắc bằng thông báo hệ điều hành: tối hôm trước (18:00–22:30), sáng hôm học (từ 07:00, nếu còn hơn 1 giờ),
  lúc lớp mở, và khi đã vào giờ 5′ mà em chưa vào lớp. Mỗi lời nhắc chỉ hiện một lần (`da_nhac.dat`).
- **Cửa sổ lịch học riêng** (440×720, `#lich`): buổi tới + đếm ngược (lớp mở thì có nút Vào lớp), lịch theo tuần với
  chấm màu kết quả, danh sách buổi trong ngày, chọn hồ sơ khi máy có nhiều em, cài đặt nhắc lịch. Mở từ khay, thông báo
  nhắc lịch hoặc nút “Lịch học”; trong giờ học không mở được.
- Bản dev (`npm run dev`) không ghi vào danh sách tự chạy của máy. Linux GNOME cần extension AppIndicator để thấy icon khay.

## Thoát khi có sự cố

- GV bấm **Kết thúc buổi** hoặc **Mở khoá máy** (kèm lý do) trên lưới giám sát — máy mở trong ≤ 10 giây.
- **Mã thoát** của buổi (GV xem trên lưới) — máy tự kiểm tra, không cần mạng.
- **Mã khẩn cấp** của máy (admin: Cấu hình app học sinh → Máy) — đổi mỗi 6 giờ, dùng khi mất mạng.
- Mất mạng: máy tự mở khoá sau giờ kết thúc + `offline_mo_khoa_sau_phut` (mặc định 180 phút).
