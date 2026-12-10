import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import StudentManagementPage from './StudentManagementPage';
import studentAPI from '../../../api/studentAPI';
import routeAPI from '../../../api/routeAPI';

jest.mock('../../../api/routeAPI', () => ({ getAll: jest.fn() }));

jest.mock('../../../api/studentAPI', () => ({
  getAllStudents: jest.fn(),
  getParents: jest.fn(),
  getStops: jest.fn(),
  createStudent: jest.fn(),
  updateStudent: jest.fn(),
  deleteStudent: jest.fn(),
}));

const students = [
  {
    student_id: 'HS001',
    name: 'Nguyễn Văn An',
    class_name: '5A1',
    school_name: 'Trường Nguyễn Trãi',
    gender: 'Nam',
    parent_id: 'PH001',
    parent_name: 'Phụ huynh An',
    stop_id: 'STOP1',
    dropoff_stop_id: 'STOP2',
    pickup_address: '273 An Dương Vương',
    route_id: 'TD1',
    route_name: 'Tuyến 1',
  },
  { student_id: 42, name: null, route_id: null },
];

beforeEach(() => {
  jest.clearAllMocks();
  routeAPI.getAll.mockResolvedValue({ data: [{ route_id: 'TD1', route_name: 'Tuyến 1' }] });
  studentAPI.getAllStudents.mockReset();
  studentAPI.createStudent.mockReset();
  studentAPI.updateStudent.mockReset();
  studentAPI.deleteStudent.mockReset();
  studentAPI.getParents.mockReset().mockResolvedValue({
    data: [{ id: 'PH001', name: 'Phụ huynh An' }, { id: 'PH002', name: 'Phụ huynh Bình' }],
  });
  studentAPI.getStops.mockReset().mockResolvedValue({
    data: { success: true, data: [
      { stop_id: 'STOP1', stop_name: 'Cổng trường', address: 'Đường A', route_ids: 'TD1', route_name: 'Tuyến 1' },
      { stop_id: 'STOP2', stop_name: 'Cổng trường', address: 'Đường B', route_ids: 'TD1', route_name: 'Tuyến 1' },
    ] },
  });
});

test('creates a student with supported fields and reloads the list', async () => {
  const created = { student_id: 'HS003', name: 'Học sinh mới', class_name: '1A', school_name: 'Trường A' };
  studentAPI.getAllStudents
    .mockResolvedValueOnce({ data: { success: true, data: students } })
    .mockResolvedValueOnce({ data: { success: true, data: [...students, created] } });
  studentAPI.createStudent.mockResolvedValue({ data: { success: true, data: created } });
  render(<StudentManagementPage />);
  await screen.findByText('Nguyễn Văn An');
  fireEvent.click(screen.getByRole('button', { name: /Thêm Học Sinh/i }));
  await screen.findByRole('option', { name: 'Phụ huynh An (PH001)' });
  expect(screen.queryByLabelText(/Mã học sinh/)).not.toBeInTheDocument();
  expect(screen.getByText('Hệ thống tự tạo sau khi lưu')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Họ và tên *'), { target: { value: 'Học sinh mới' } });
  fireEvent.change(screen.getByLabelText('Lớp *'), { target: { value: '1A' } });
  fireEvent.change(screen.getByLabelText('Trường *'), { target: { value: 'Trường A' } });
  fireEvent.change(screen.getByLabelText('Phụ huynh'), { target: { value: 'PH001' } });
  fireEvent.change(screen.getByLabelText('Điểm đón'), { target: { value: 'STOP1' } });
  expect(screen.getByLabelText('Tuyến xe')).toBeEnabled();
  expect(screen.getByRole('option', { name: 'Tuyến 1 (TD1)' })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Tuyến xe'), { target: { value: 'TD1' } });
  fireEvent.change(screen.getByLabelText('Điểm trả'), { target: { value: 'STOP2' } });
  fireEvent.click(screen.getByRole('button', { name: 'Thêm học sinh' }));
  expect(await screen.findByText('Học sinh mới')).toBeInTheDocument();
  expect(studentAPI.createStudent).toHaveBeenCalledWith({
    name: 'Học sinh mới', class_name: '1A', school_name: 'Trường A',
    gender: null, parent_id: 'PH001', route_id: 'TD1', stop_id: 'STOP1', dropoff_stop_id: 'STOP2',
  });
});

test('updates the student while retaining linked IDs and reloads the list', async () => {
  const updated = { ...students[0], name: 'Tên mới' };
  studentAPI.getAllStudents
    .mockResolvedValueOnce({ data: { success: true, data: students } })
    .mockResolvedValueOnce({ data: { success: true, data: [updated] } });
  studentAPI.updateStudent.mockResolvedValue({ data: { success: true, data: updated } });
  render(<StudentManagementPage />);
  fireEvent.click(within((await screen.findByText('Nguyễn Văn An')).closest('article')).getByText('Xem chi tiết'));
  fireEvent.click(screen.getByRole('button', { name: 'Chỉnh sửa' }));
  await screen.findByRole('option', { name: 'Phụ huynh An (PH001)' });
  expect(screen.getByLabelText('Mã học sinh')).toBeDisabled();
  expect(screen.getByLabelText('Phụ huynh')).toHaveValue('PH001');
  expect(screen.getByLabelText('Điểm đón')).toHaveValue('STOP1');
  expect(screen.getByLabelText('Điểm trả')).toHaveValue('STOP2');
  fireEvent.change(screen.getByLabelText('Họ và tên *'), { target: { value: 'Tên mới' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
  expect(await screen.findByText('Tên mới')).toBeInTheDocument();
  expect(studentAPI.updateStudent).toHaveBeenCalledWith('HS001', {
    student_id: 'HS001', name: 'Tên mới', class_name: '5A1', school_name: 'Trường Nguyễn Trãi',
    gender: 'Nam', parent_id: 'PH001', route_id: 'TD1', stop_id: 'STOP1', dropoff_stop_id: 'STOP2',
  });
});

test('adding from a detail view creates a new student instead of updating the selected student', async () => {
  studentAPI.getAllStudents.mockResolvedValue({ data: { success: true, data: students } });
  studentAPI.createStudent.mockResolvedValue({ data: { success: true } });
  render(<StudentManagementPage />);
  fireEvent.click(within((await screen.findByText('Nguyễn Văn An')).closest('article')).getByText('Xem chi tiết'));
  fireEvent.click(screen.getByRole('button', { name: /Thêm Học Sinh/i }));
  await screen.findByRole('option', { name: 'Phụ huynh An (PH001)' });
  fireEvent.change(screen.getByLabelText('Họ và tên *'), { target: { value: 'Tên mới' } });
  fireEvent.change(screen.getByLabelText('Lớp *'), { target: { value: '1A' } });
  fireEvent.change(screen.getByLabelText('Trường *'), { target: { value: 'Trường A' } });
  fireEvent.click(screen.getByRole('button', { name: 'Thêm học sinh' }));
  await waitFor(() => expect(studentAPI.createStudent).toHaveBeenCalledTimes(1));
  expect(studentAPI.updateStudent).not.toHaveBeenCalled();
  await screen.findByText('Nguyễn Văn An');
});

test('keeps form data and shows API errors when saving fails', async () => {
  studentAPI.getAllStudents.mockResolvedValue({ data: { success: true, data: students } });
  studentAPI.createStudent.mockRejectedValue({ response: { data: { message: 'Mã học sinh đã tồn tại' } } });
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  render(<StudentManagementPage />);
  await screen.findByText('Nguyễn Văn An');
  fireEvent.click(screen.getByRole('button', { name: /Thêm Học Sinh/i }));
  await screen.findByRole('option', { name: 'Phụ huynh An (PH001)' });
  fireEvent.change(screen.getByLabelText('Họ và tên *'), { target: { value: 'Tên' } });
  fireEvent.change(screen.getByLabelText('Lớp *'), { target: { value: '1A' } });
  fireEvent.change(screen.getByLabelText('Trường *'), { target: { value: 'Trường A' } });
  fireEvent.click(screen.getByRole('button', { name: 'Thêm học sinh' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Mã học sinh đã tồn tại');
  expect(screen.getByLabelText('Họ và tên *')).toHaveValue('Tên');
  expect(screen.getByRole('button', { name: 'Thêm học sinh' })).toBeEnabled();
  log.mockRestore();
});

test('allows clearing existing parent and stops when editing', async () => {
  studentAPI.getAllStudents.mockResolvedValue({ data: { success: true, data: students } });
  studentAPI.updateStudent.mockResolvedValue({ data: { success: true } });
  render(<StudentManagementPage />);
  fireEvent.click(within((await screen.findByText('Nguyễn Văn An')).closest('article')).getByText('Xem chi tiết'));
  fireEvent.click(screen.getByRole('button', { name: 'Chỉnh sửa' }));
  await screen.findByRole('option', { name: 'Phụ huynh An (PH001)' });
  fireEvent.change(screen.getByLabelText('Phụ huynh'), { target: { value: '' } });
  fireEvent.change(screen.getByLabelText('Điểm đón'), { target: { value: '' } });
  fireEvent.change(screen.getByLabelText('Điểm trả'), { target: { value: '' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
  await waitFor(() => expect(studentAPI.updateStudent).toHaveBeenCalledWith('HS001', expect.objectContaining({
    parent_id: null, stop_id: null, dropoff_stop_id: null,
  })));
  await screen.findByText('Nguyễn Văn An');
});

test('blocks saving and allows retry when lookup lists fail to load', async () => {
  studentAPI.getAllStudents.mockResolvedValue({ data: { success: true, data: students } });
  studentAPI.getStops.mockRejectedValueOnce(new Error('Network error'));
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  render(<StudentManagementPage />);
  await screen.findByText('Nguyễn Văn An');
  fireEvent.click(screen.getByRole('button', { name: /Thêm Học Sinh/i }));
  fireEvent.change(screen.getByLabelText('Họ và tên *'), { target: { value: 'Tên mới' } });
  expect(await screen.findByRole('alert')).toHaveTextContent('Không thể tải danh sách');
  expect(screen.getByRole('button', { name: 'Thêm học sinh' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
  await screen.findByRole('option', { name: 'Phụ huynh An (PH001)' });
  expect(screen.getByLabelText('Họ và tên *')).toHaveValue('Tên mới');
  expect(screen.getByRole('button', { name: 'Thêm học sinh' })).toBeEnabled();
  expect(screen.getAllByRole('option', { name: 'Cổng trường - STOP1 - Tuyến 1 - Đường A' })).toHaveLength(2);
  expect(screen.getAllByRole('option', { name: 'Cổng trường - STOP2 - Tuyến 1 - Đường B' })).toHaveLength(2);
  log.mockRestore();
});

test('preserves existing IDs not present in the lookup lists', async () => {
  studentAPI.getAllStudents.mockResolvedValue({ data: { success: true, data: students } });
  studentAPI.getParents.mockResolvedValue({ data: [] });
  studentAPI.getStops.mockResolvedValue({ data: { success: true, data: [] } });
  render(<StudentManagementPage />);
  fireEvent.click(within((await screen.findByText('Nguyễn Văn An')).closest('article')).getByText('Xem chi tiết'));
  fireEvent.click(screen.getByRole('button', { name: 'Chỉnh sửa' }));
  await waitFor(() => expect(screen.getByLabelText('Phụ huynh')).toBeEnabled());
  expect(screen.getByLabelText('Phụ huynh')).toHaveValue('PH001');
  expect(screen.getByLabelText('Điểm đón')).toHaveValue('STOP1');
  expect(screen.getByLabelText('Điểm trả')).toHaveValue('STOP2');
  expect(screen.getByRole('option', { name: 'Không tìm thấy phụ huynh (PH001)' })).toBeInTheDocument();
});

test('requires confirmation before deletion and reloads after success', async () => {
  studentAPI.getAllStudents
    .mockResolvedValueOnce({ data: { success: true, data: students } })
    .mockResolvedValueOnce({ data: { success: true, data: [students[1]] } });
  studentAPI.deleteStudent.mockResolvedValue({ data: { success: true } });
  const confirm = jest.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
  render(<StudentManagementPage />);
  fireEvent.click(within((await screen.findByText('Nguyễn Văn An')).closest('article')).getByText('Xem chi tiết'));
  fireEvent.click(screen.getByRole('button', { name: 'Xóa học sinh' }));
  expect(studentAPI.deleteStudent).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Xóa học sinh' }));
  await waitFor(() => expect(studentAPI.deleteStudent).toHaveBeenCalledWith('HS001'));
  expect(await screen.findByText('Chưa có tên')).toBeInTheDocument();
  expect(screen.queryByText('Nguyễn Văn An')).not.toBeInTheDocument();
  confirm.mockRestore();
});

test('keeps the detail view and reports a deletion failure', async () => {
  studentAPI.getAllStudents.mockResolvedValue({ data: { success: true, data: students } });
  studentAPI.deleteStudent.mockRejectedValue({ response: { data: { message: 'Không thể xóa' } } });
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  render(<StudentManagementPage />);
  fireEvent.click(within((await screen.findByText('Nguyễn Văn An')).closest('article')).getByText('Xem chi tiết'));
  fireEvent.click(screen.getByRole('button', { name: 'Xóa học sinh' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Không thể xóa');
  expect(screen.getByRole('heading', { name: 'Chi tiết học sinh' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Xóa học sinh' })).toBeEnabled();
  confirm.mockRestore();
  log.mockRestore();
});

test('reports refresh failure after a successful deletion without retrying deletion', async () => {
  studentAPI.getAllStudents
    .mockResolvedValueOnce({ data: { success: true, data: students } })
    .mockRejectedValueOnce(new Error('Network error'));
  studentAPI.deleteStudent.mockResolvedValue({ data: { success: true } });
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  render(<StudentManagementPage />);
  fireEvent.click(within((await screen.findByText('Nguyễn Văn An')).closest('article')).getByText('Xem chi tiết'));
  fireEvent.click(screen.getByRole('button', { name: 'Xóa học sinh' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Đã lưu thay đổi nhưng không thể tải lại');
  expect(studentAPI.deleteStudent).toHaveBeenCalledTimes(1);
  confirm.mockRestore();
  log.mockRestore();
});

test('renders real students, filters by route and searches by ID', async () => {
  studentAPI.getAllStudents.mockResolvedValue({ data: { success: true, data: students } });
  render(<StudentManagementPage />);

  expect(screen.getByRole('status')).toBeInTheDocument();
  expect(await screen.findByText('Nguyễn Văn An')).toBeInTheDocument();
  expect(screen.getByText('273 An Dương Vương')).toBeInTheDocument();
  expect(screen.getByText('Chưa có tuyến')).toBeInTheDocument();
  expect(screen.queryByText('6:55')).not.toBeInTheDocument();

  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'TD1' } });
  expect(screen.queryByText('Chưa có tên')).not.toBeInTheDocument();
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'all' } });
  fireEvent.change(screen.getByPlaceholderText(/Tìm kiếm học sinh/), { target: { value: ' 42 ' } });
  expect(screen.getByText('Chưa có tên')).toBeInTheDocument();
  expect(screen.queryByText('Nguyễn Văn An')).not.toBeInTheDocument();
});

test('shows actual student details and returns to the list', async () => {
  studentAPI.getAllStudents.mockResolvedValue({ data: { success: true, data: students } });
  render(<StudentManagementPage />);

  const card = (await screen.findByText('Nguyễn Văn An')).closest('article');
  fireEvent.click(within(card).getByRole('button', { name: 'Xem chi tiết' }));
  expect(screen.getByText('Phụ huynh An')).toBeInTheDocument();
  expect(screen.getByText('5A1')).toBeInTheDocument();
  expect(screen.getByText('Trường Nguyễn Trãi')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '← Quay lại' }));
  expect(screen.getByText('Nguyễn Văn An')).toBeInTheDocument();
});

test('distinguishes an empty list from a failed request', async () => {
  studentAPI.getAllStudents.mockResolvedValueOnce({ data: { success: true, data: [] } });
  const { unmount } = render(<StudentManagementPage />);
  expect(await screen.findByText('Không tìm thấy học sinh phù hợp')).toBeInTheDocument();
  unmount();

  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  studentAPI.getAllStudents.mockRejectedValueOnce(new Error('Network error'));
  render(<StudentManagementPage />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Không thể tải danh sách học sinh');
  expect(screen.queryByText('Không tìm thấy học sinh phù hợp')).not.toBeInTheDocument();
  log.mockRestore();
});
