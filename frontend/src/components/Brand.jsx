export default function Brand({ compact = false }) {
    return (
        <span className="brand">
            <img className="brand-mark" src="/sprout.svg" width="40" height="40" alt="" />
            {!compact && 'BhoomiSense'}
        </span>
    );
}
