export const GRID_COLUMNS = [
  {
    key: 'project_id',
    label: 'Project',
    width: '116px',
    searchable: true,
    sortable: true,
  },
  {
    key: 'company_id',
    label: 'Company',
    width: '112px',
    searchable: true,
    sortable: true,
  },
  {
    key: 'project_name',
    label: 'Project Name',
    width: '260px',
    searchable: true,
    sortable: true,
  },
  {
    key: 'project_status',
    label: 'Status',
    width: '118px',
    filterable: true,
    sortable: true,
  },
  {
    key: 'automation_type',
    label: 'Automation',
    width: '190px',
    filterable: true,
    sortable: true,
  },
  {
    key: 'department',
    label: 'Department',
    width: '210px',
    filterable: true,
    sortable: true,
  },
  {
    key: 'industry',
    label: 'Industry',
    width: '230px',
    filterable: true,
    sortable: true,
  },
  {
    key: 'country',
    label: 'Country',
    width: '150px',
    searchable: true,
    sortable: true,
  },
  {
    key: 'robots_deployed',
    label: 'Robots',
    width: '102px',
    align: 'right',
    numeric: true,
    sortable: true,
  },
  {
    key: 'budget_usd',
    label: 'Budget',
    width: '138px',
    align: 'right',
    numeric: true,
    money: true,
    sortable: true,
    primarySort: true,
  },
  {
    key: 'annual_savings_usd',
    label: 'Savings',
    width: '148px',
    align: 'right',
    numeric: true,
    money: true,
    sortable: true,
  },
  {
    key: 'roi_percent',
    label: 'ROI',
    width: '100px',
    align: 'right',
    numeric: true,
    percent: true,
    sortable: true,
    primarySort: true,
  },
  {
    key: 'employee_hours_saved',
    label: 'Hours Saved',
    width: '140px',
    align: 'right',
    numeric: true,
    sortable: true,
    primarySort: true,
  },
  {
    key: 'implementation_partner',
    label: 'Partner',
    width: '180px',
    searchable: true,
    sortable: true,
  },
  {
    key: 'ai_enabled',
    label: 'AI',
    width: '78px',
    sortable: true,
  },
  {
    key: 'cloud_deployment',
    label: 'Cloud',
    width: '88px',
    sortable: true,
  },
];

export const SORT_HINT_COLUMNS = new Set([
  'budget_usd',
  'roi_percent',
  'employee_hours_saved',
]);

export const FILTER_FIELDS = [
  { key: 'automation_type', label: 'Automation Type' },
  { key: 'department', label: 'Department' },
  { key: 'industry', label: 'Industry' },
];

export const ROW_HEIGHT = 44;
export const GRID_OVERSCAN = 9;
