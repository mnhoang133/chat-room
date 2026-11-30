import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as api from '../../services/api';
import { MessageComposer } from '../MessageComposer';

describe('MessageComposer', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('khóa nút Gửi trong lúc upload ảnh và giữ nguyên văn bản khi upload thất bại', async () => {
    let rejectUpload!: (err: Error) => void;
    vi.spyOn(api, 'uploadImage').mockImplementation(
      () =>
        new Promise((_, reject) => {
          rejectUpload = reject;
        }),
    );

    render(<MessageComposer roomId="chung" onSend={vi.fn()} />);

    const editorEl = await waitFor(() =>
      document.querySelector('[contenteditable="true"]') as HTMLElement,
    );
    expect(editorEl).not.toBeNull();

    // Nhập nội dung nháp vào Tiptap
    editorEl.innerHTML = '<p>Nội dung quan trọng cần giữ</p>';
    fireEvent.input(editorEl);

    const fileInput = screen.getByLabelText(
      'Chọn tệp ảnh đính kèm',
    ) as HTMLInputElement;
    const fakeFile = new File(['hello'], 'fake.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [fakeFile] } });

    // Đang upload -> nút Gửi bị disable
    const sendButton = screen.getByRole('button', { name: 'Gửi tin nhắn' });
    expect(sendButton).toBeDisabled();
    expect(screen.getByText('Đang tải ảnh lên...')).toBeInTheDocument();

    // Upload thất bại từ server
    rejectUpload(
      new api.ApiError(
        400,
        'INVALID_IMAGE_FILE',
        'Tệp tải lên không phải ảnh hợp lệ.',
      ),
    );

    await waitFor(() => {
      expect(
        screen.getByText('Tệp tải lên không phải ảnh hợp lệ.'),
      ).toBeInTheDocument();
    });

    // Nút Gửi mở lại và nội dung văn bản vẫn giữ nguyên 100%
    expect(sendButton).not.toBeDisabled();
    expect(editorEl.textContent).toContain('Nội dung quan trọng cần giữ');
  });
});
