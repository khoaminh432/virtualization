import { render, screen } from '@testing-library/react';
import axios from 'axios';
import App from './App';

jest.mock('./Admin', () => () => <div>Admin</div>);
jest.mock('./DriverSuccess', () => () => <div>Driver</div>);
jest.mock('./ParentSuccess', () => () => <div>Parent</div>);

test('renders G5BUS login screen after checking for an existing session', async () => {
  const sessionRequest = jest.spyOn(axios, 'get').mockRejectedValue({ response: { status: 401 } });
  render(<App />);
  expect(await screen.findByText('G5BUS')).toBeInTheDocument();
  expect(await screen.findByRole('heading', { name: /login/i })).toBeInTheDocument();
  sessionRequest.mockRestore();
});
