//@ts-check

/**
 * @type {import('next').NextConfig}
 **/
const nextConfig = {
    output: 'standalone',

    redirects: async () => {
        return [
            {
                source: '/',
                destination: `/units`,
                permanent: false,
            },
        ];
    },
};

module.exports = nextConfig;
