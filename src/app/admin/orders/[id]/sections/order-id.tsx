// Tells an action which order the form belongs to.
export const OrderId = ({ id }: { id: string }) => <input type="hidden" name="order" value={id} />;
