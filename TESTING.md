# Kiểm thử Bing Auto Search

Chạy `node --test` tại thư mục chứa `manifest.json`. Các bài kiểm thử dùng thư viện chuẩn Node.js và không gửi truy vấn đến Bing.

- `tests/config.test.js` kiểm tra xáo trộn, tạo truy vấn theo năm, khôi phục danh sách chủ đề, giới hạn thời gian ngẫu nhiên và điều kiện thử lại.
- `tests/background.test.js` chạy service worker với các API Chrome giả lập để kiểm tra tiến độ, lỗi, dừng và khôi phục phiên.

## Checklist cho Chrome và Edge

Dùng hồ sơ thử nghiệm. Nạp thư mục qua **Load unpacked** hoặc bấm **Reload** nếu đã cài. Có thể xem `searchState`, `searchLogs` và `autoStart` bằng `await chrome.storage.local.get(null)` trong Console của service worker. Đóng DevTools trước khi thử cho worker ngừng hoạt động.

- [ ] **Cài mới.** Công tắc tự chạy mặc định bật. Khi chưa tương tác, cài đặt, mở cửa sổ mới và khởi động lại trình duyệt đều không mở tab Bing. Bấm **Bắt đầu** hoặc tắt rồi bật lại công tắc để kích hoạt.
- [ ] **Đóng tab giữa chừng.** Giữ một cửa sổ thường và đóng tab tìm kiếm khi đang gõ. Lượt dở không được cộng. Kiểm tra nhật ký thử lại hoặc bỏ qua tùy lỗi. Phiên tiếp tục với tab mới.
- [ ] **Đóng hết cửa sổ, tắt rồi mở lại Chrome.** Ghi nhớ số lượt đã xong. Khi tự chạy đã kích hoạt, mở lại trong ngày sẽ tiếp tục từ số đó. Nếu tắt tự chạy, phiên chờ bấm **Tiếp tục**. Truy vấn mới không lặp truy vấn đã dùng.
- [ ] **Khởi động lại worker.** Khi đang gõ, dừng service worker từ trang quản lý worker của trình duyệt. Khi worker thức dậy, tab cũ phải đóng. Sau khi dừng hoặc hoàn tất, `await chrome.storage.session.get('searchTabId')` trả về đối tượng rỗng. Chỉ kiểm tra mã tab trong cùng phiên trình duyệt.
- [ ] **Qua nửa đêm.** Bật tự chạy và giữ máy thức với một cửa sổ thường. Nếu phiên cũ đang chạy, tab cũ được dọn. Khi báo thức 0h theo giờ máy được xử lý, chỉ có một phiên mới với số đếm và nhật ký ngày mới. Khi tắt tự chạy, ngày mới chờ thao tác thủ công.
- [ ] **Mất mạng.** Ngắt mạng khi tải trang. Với lỗi hết hạn, thiếu ô tìm kiếm hoặc mất kênh phản hồi, cùng truy vấn được thử thêm tối đa hai lần, cách nhau 3–5 giây. Lượt thất bại bị bỏ qua. Khôi phục mạng và kiểm tra một lượt thành công xóa chuỗi lỗi. Sau ba lượt lỗi liên tiếp, kiểm tra nút **Tiếp tục** kể cả ở 0/33.
- [ ] **Nhấn Dừng liên tục.** Thử khi đang gõ, đang chờ thử lại và khi nghỉ giữa các lượt. Chỉ một dòng dừng được ghi, tab tạm đóng và số lượt đã xong giữ nguyên. Mở cửa sổ mới trong ngày không tự chạy lại. Bấm **Tiếp tục** để chạy tiếp và kiểm tra nhật ký còn đủ các phiên.
- [ ] **Đủ 33 lượt.** Nút chạy bị vô hiệu hóa. Mở lại trình duyệt trong ngày không tạo lượt thứ 34.
- [ ] **Giao diện.** Đối chiếu phiên bản với `manifest.json`, kiểm tra ngày giờ địa phương, tiếng Việt và tiếng Anh. Kiểm tra cả hai tệp `icons/icon48.png` và `icons/icon128.png` khi đóng gói.

## Checklist cho mobile.html

Đặt `mobile.html` và `config.js` cùng thư mục trên một máy chủ HTTPS. Dùng cùng trình duyệt và cùng địa chỉ trang khi kiểm tra lưu tiến độ.

- [ ] Khi đang gõ, bấm **Dừng lại** trước khi gửi. Số lượt giữ nguyên. Sau một lần gửi, tải lại trang và kiểm tra nút **Tiếp tục** cùng số lượt đã lưu trong `localStorage.bingSearchProgress`.
- [ ] Mở hai tab trên trình duyệt hỗ trợ Web Locks. Chỉ một tab được chạy. Khi đủ 33 lượt gửi, tải lại vẫn không chạy thêm. Sang ngày mới, nút **Bắt đầu** khả dụng.
- [ ] Chuyển tab, tắt màn hình rồi quay lại. Kiểm tra cảnh báo luôn hiện và trang xin lại Screen Wake Lock nếu được hỗ trợ. Bấm dừng để giải phóng khóa.
- [ ] Kiểm tra không có cửa sổ bật lên. Khi iframe báo lỗi hoặc hết 20 giây chờ, phiên dừng và ghi lý do. Với `X-Frame-Options: DENY`, trình duyệt vẫn có thể phát `load`. Nhật ký phải ghi rõ chưa xác minh được kết quả. Bộ đếm mobile tính số lần gửi biểu mẫu.

## Khóa dịch và tham số

Hai tệp `_locales/en/messages.json` và `_locales/vi/messages.json` dùng chung 33 khóa. Manifest dùng `description`. Popup và các script sử dụng những khóa còn lại.

| Khóa | `$1` | `$2` |
| --- | --- | --- |
| `description`, `language`, `ready`, `firstStart`, `autoStart` | — | — |
| `start`, `stop`, `log`, `resume`, `reached`, `finished` | — | — |
| `running`, `starting`, `stopped`, `paused`, `error`, `reading` | — | — |
| `pageTimeout`, `submitFailed`, `missingBox`, `previousPaused`, `failureLimit` | — | — |
| `completed` | Số lượt đã xong | — |
| `startLog`, `autoLog` | Mục tiêu trong ngày | — |
| `waiting` | Số giây nghỉ | — |
| `errorLog` | Nội dung lỗi | — |
| `resumeLog`, `pausedLog`, `stoppedLog` | Số lượt đã xong | Mục tiêu trong ngày |
| `searching` | Số thứ tự lượt đang chạy | Mục tiêu trong ngày |
| `retryLog` | Lần thử lại (1 hoặc 2) | Lý do |
| `skipLog` | Truy vấn đã bỏ qua | Lý do |
