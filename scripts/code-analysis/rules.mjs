// Additional PR rules; normal lint retains the existing project configuration.
export const rules = {
  'no-unused-vars': 'error',
  'no-unreachable': 'error',
  'no-empty': ['error', { allowEmptyCatch: false }],
  complexity: ['error', { max: 20 }],
};
