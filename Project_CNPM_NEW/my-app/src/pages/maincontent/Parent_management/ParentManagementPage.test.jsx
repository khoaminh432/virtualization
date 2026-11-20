import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import ParentManagementPage from './ParentManagementPage';
import parentAPI from '../../../api/parentAPI';

jest.mock('../../../api/parentAPI', () => ({
  getAll: jest.fn(), create: jest.fn(), update: jest.fn(), remove: jest.fn(),
}));

const parent = { parent_id: 'PH001', name: 'Phụ huynh A', phone: '123', email: null, age: 30, sex: 'Nam', user_id: 1 };

beforeEach(() => {
  jest.clearAllMocks();
  parentAPI.getAll.mockReset().mockResolvedValue({ data: { success: true, data: [parent] } });
  parentAPI.create.mockReset();
  parentAPI.update.mockReset();
  parentAPI.remove.mockReset();
});

test('creates a parent and refreshes the list', async () => {
  parentAPI.create.mockResolvedValue({ data: { success: true } });
  parentAPI.getAll.mockResolvedValueOnce({ data: { success: true, data: [parent] } })
    .mockResolvedValueOnce({ data: { success: true, data: [parent, { parent_id: 'PH002', name: 'Phụ huynh B' }] } });
  render(<ParentManagementPage />);
  await screen.findByText('Phụ huynh A');
  fireEvent.click(screen.getByRole('button', { name: 'Thêm phụ huynh' }));
  fireEvent.change(screen.getByLabelText('Mã phụ huynh *'), { target: { value: 'PH002' } });
  fireEvent.change(screen.getByLabelText('Họ và tên *'), { target: { value: 'Phụ huynh B' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
  expect(await screen.findByText('Phụ huynh B')).toBeInTheDocument();
  expect(parentAPI.create).toHaveBeenCalledWith({ parent_id: 'PH002', name: 'Phụ huynh B', phone: null, email: null, age: null, sex: null, user_id: null });
});

test('edits a parent with existing fields preserved', async () => {
  parentAPI.update.mockResolvedValue({ data: { success: true } });
  render(<ParentManagementPage />);
  fireEvent.click(within((await screen.findByText('Phụ huynh A')).closest('section')).getByRole('button', { name: 'Chỉnh sửa' }));
  expect(screen.getByLabelText('Mã phụ huynh *')).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Họ và tên *'), { target: { value: 'Tên mới' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
  await screen.findByText('Phụ huynh A');
  expect(parentAPI.update).toHaveBeenCalledWith('PH001', { name: 'Tên mới', phone: '123', email: null, age: 30, sex: 'Nam', user_id: 1 });
});

test('reports API conflict without hiding the parent', async () => {
  parentAPI.remove.mockRejectedValue({ response: { data: { message: 'Phụ huynh đang liên kết với học sinh' } } });
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  render(<ParentManagementPage />);
  fireEvent.click(within((await screen.findByText('Phụ huynh A')).closest('section')).getByRole('button', { name: 'Xóa' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('đang liên kết với học sinh');
  expect(screen.getByText('Phụ huynh A')).toBeInTheDocument();
  confirm.mockRestore();
  log.mockRestore();
});

test('confirms deletion and reloads the list', async () => {
  parentAPI.remove.mockResolvedValue({ data: { success: true } });
  parentAPI.getAll.mockResolvedValueOnce({ data: { success: true, data: [parent] } })
    .mockResolvedValueOnce({ data: { success: true, data: [] } });
  const confirm = jest.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
  render(<ParentManagementPage />);
  const section = (await screen.findByText('Phụ huynh A')).closest('section');
  fireEvent.click(within(section).getByRole('button', { name: 'Xóa' }));
  expect(parentAPI.remove).not.toHaveBeenCalled();
  fireEvent.click(within(section).getByRole('button', { name: 'Xóa' }));
  expect(await screen.findByText('Không tìm thấy phụ huynh.')).toBeInTheDocument();
  expect(parentAPI.remove).toHaveBeenCalledWith('PH001');
  confirm.mockRestore();
});

test('retries a failed parent list request', async () => {
  parentAPI.getAll.mockRejectedValueOnce(new Error('Network error'));
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  render(<ParentManagementPage />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Không thể tải danh sách phụ huynh');
  fireEvent.click(screen.getByRole('button', { name: 'Tải lại' }));
  expect(await screen.findByText('Phụ huynh A')).toBeInTheDocument();
  log.mockRestore();
});

test('updates the visible count and empty state while searching', async () => {
  render(<ParentManagementPage />);
  await screen.findByText('Phụ huynh A');
  expect(screen.getByText('Hiển thị 1 / 1 phụ huynh')).toBeInTheDocument();
  fireEvent.change(screen.getByRole('textbox', { name: 'Tìm phụ huynh' }), { target: { value: 'không có' } });
  expect(screen.getByText('Hiển thị 0 / 1 phụ huynh')).toBeInTheDocument();
  expect(screen.getByText('Hãy thử tìm bằng tên, mã hoặc số điện thoại khác.')).toBeInTheDocument();
});
