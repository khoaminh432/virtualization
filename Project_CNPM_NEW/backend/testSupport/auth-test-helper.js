function mockAdminSession(pool, user = { user_id: 1, username: 'test-admin', role: 'admin', linked_id: null }) {
  const descriptor = Object.getOwnPropertyDescriptor(pool, 'query');
  let queryImplementation = pool.query.bind(pool);
  const authenticatedQuery = async (...args) => {
    if (typeof args[0] === 'string' && args[0].includes('FROM auth_sessions s')) {
      return [[user]];
    }
    return queryImplementation(...args);
  };

  Object.defineProperty(pool, 'query', {
    configurable: true,
    enumerable: descriptor?.enumerable ?? true,
    get: () => authenticatedQuery,
    set: implementation => { queryImplementation = implementation; },
  });

  return () => {
    if (descriptor) Object.defineProperty(pool, 'query', descriptor);
    else delete pool.query;
  };
}

module.exports = { mockAdminSession };
