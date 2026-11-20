import axiosClient from './AxiosClient';

const parentAPI = {
  getAll: () => axiosClient.get('/parents'),
  create: data => axiosClient.post('/parents', data),
  update: (id, data) => axiosClient.put(`/parents/${encodeURIComponent(id)}`, data),
  remove: id => axiosClient.delete(`/parents/${encodeURIComponent(id)}`),
};

export default parentAPI;
