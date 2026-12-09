const authRequestDTOs = require('./request/auth.request.dto');
const userResponseDTOs = require('./response/user.response.dto');

// Add upcoming domain Request DTOs here as you implement them:
// const contactRequestDTOs = require('./request/contact.request.dto');
// const gigRequestDTOs = require('./request/gig.request.dto');
// const calendarRequestDTOs = require('./request/calendar.request.dto');
// const kanbanRequestDTOs = require('./request/kanban.request.dto');
// const paymentRequestDTOs = require('./request/payment.request.dto');

// Add upcoming domain Response DTOs here as you implement them:
// const contactResponseDTOs = require('./response/contact.response.dto');
// const gigResponseDTOs = require('./response/gig.response.dto');
// const calendarResponseDTOs = require('./response/calendar.response.dto');
// const kanbanResponseDTOs = require('./response/kanban.response.dto');
// const paymentResponseDTOs = require('./response/payment.response.dto');
// const invoiceResponseDTOs = require('./response/invoice.response.dto');

module.exports = {
  ...authRequestDTOs,
  ...userResponseDTOs,
};
