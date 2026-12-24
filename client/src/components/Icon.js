/** An icon of Font Awesome. */
export default function Icon({ name, isBrand = false }) {
    return <i className={`${isBrand ? "fa-brands" : "fa-solid"} fa-${name}`} aria-hidden="true" />;
}
