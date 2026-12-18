/** First steps for each problem, written for the person in the store. */
const STEPS = {
  'food-safety': ['Stop using this food now.', 'Keep it apart and label it "Do not use".', 'Do not throw it away until the quality team says so.'],
  'pos-it': ['Write bills by hand for now.', 'Restart the POS and the internet router.', 'Tell the IT team if it is still down after 5 minutes.'],
  payment: ['Accept cash for now.', 'Do not charge a customer twice.', 'Check the payment app for failed payments.'],
  equipment: ['Switch it off at the wall.', 'Move cold food to a working fridge.', 'Do not open or repair it yourself.'],
  supply: ['Count what arrived.', 'Take a photo of damaged goods.', 'Do not sign for missing items.'],
  'online-orders': ['Check that the store is marked as open in the app.', 'Restart the tablet.', 'Tell customers about delays.'],
  complaint: ['Say sorry and listen.', 'Offer a fresh dish or a refund.', 'Write down the order number.'],
  building: ['Keep people away from the area.', 'For a gas leak or fire, leave first and call the emergency number.'],
};

export const stepsFor = (category) => STEPS[category] ?? [];
