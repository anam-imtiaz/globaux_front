// Static export can't pre-render arbitrary [id] path segments, so record
// detail/edit routes use a query param instead of a dynamic path segment.

export const accountViewRoute = (id: string | number) => `/accounts/view?id=${id}`
export const accountEditRoute = (id: string | number) => `/accounts/edit?id=${id}`
export const accountMeetingsRoute = (id: string | number) => `/accounts/meetings?id=${id}`
export const accountMeetingAddRoute = (id: string | number) => `/accounts/meetings/add?id=${id}`
export const accountMeetingEditRoute = (id: string | number, meetingId: string | number) =>
  `/accounts/meetings/edit?id=${id}&meetingId=${meetingId}`

export const bookingEditRoute = (id: string | number) => `/booking/edit?id=${id}`
export const bookingCancelRoute = (id: string | number) => `/booking/cancel?id=${id}`
export const bookingPickupRoute = (id: string | number) => `/booking/pickup?id=${id}`
export const bookingAccountUpdateRoute = (id: string | number) => `/booking/account-update?id=${id}`

export const brandPropertyEditRoute = (id: string | number) => `/brand-properties/edit?id=${id}`
export const brandEditRoute = (id: string | number) => `/brands/edit?id=${id}`
export const companyEditRoute = (id: string | number) => `/companies/edit?id=${id}`
export const countryEditRoute = (id: string | number) => `/countries/edit?id=${id}`
export const currencyEditRoute = (id: string | number) => `/currencies/edit?id=${id}`
export const expenseTypeEditRoute = (id: string | number) => `/expense-types/edit?id=${id}`
export const userEditRoute = (id: string | number) => `/users/edit?id=${id}`
