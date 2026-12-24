// DJAZZI(24/12/2026): @expo/ui/swift-ui asks for its iPhone views as soon as
// it is loaded, which left the whole browser version blank. Its views are only
// drawn on iOS (calendar-parts.tsx tests for it first): here they are empty.
const Nothing = () => null;
const none = () => undefined;
module.exports = {
  DatePicker: Nothing, HStack: Nothing, Host: Nothing, Picker: Nothing, Spacer: Nothing, Text: Nothing,
  datePickerStyle: none, labelsHidden: none, pickerStyle: none, tag: none, tint: none,
};
