// 功能清單：導覽列、首頁與路由都由此產生 / Feature list used by the navigation, home page, and routes
module.exports = [
  {
    path: '/rmax',
    title: 'Rmax by segment',
    description: 'Compare the total Rmax of each segment, in one list or across all lists.',
    router: require('./routes/rmax'),
  },
  {
    path: '/segments',
    title: 'Computers by segment',
    description: 'Choose a list and count the supercomputers in each segment.',
    router: require('./routes/segments'),
  },
  {
    path: '/countries',
    title: 'Countries by region',
    description: 'Choose a region and list its countries.',
    router: require('./routes/countries'),
  },
  {
    path: '/cores',
    title: 'Cores by country',
    description: 'Choose a country and a list to total the cores in each segment.',
    router: require('./routes/cores'),
  },
  {
    path: '/ranks',
    title: 'Search by rank',
    description: 'Choose a list and find the computers within a rank range.',
    router: require('./routes/ranks'),
  },
  {
    path: '/systems',
    title: 'Computer history',
    description: 'Search for a computer and follow its rank and performance over time.',
    router: require('./routes/systems'),
  },
];
