#!/bin/bash

# Helper function for curl with proper error handling and optional auth
# Uses GH_TOKEN or GITHUB_TOKEN if available for authentication
_curl_github() {
    local url="$1"
    local auth_header=""
    
    if [ -n "${GH_TOKEN:-}" ]; then
        auth_header="Authorization: Bearer $GH_TOKEN"
    elif [ -n "${GITHUB_TOKEN:-}" ]; then
        auth_header="Authorization: Bearer $GITHUB_TOKEN"
    fi
    
    if [ -n "$auth_header" ]; then
        curl -fSs -H "Accept: application/vnd.github.v3+json" -H "$auth_header" "$url"
    else
        curl -fSs -H "Accept: application/vnd.github.v3+json" "$url"
    fi
}

# Helper function for curl to raw content (no auth needed typically)
_curl_raw() {
    curl -fSs "$1"
}

# Function to fetch all release branches
# Returns a list of all release branches sorted by version
fetch_all_releases() {
    # Fetch release branches
    git fetch --no-recurse-submodules origin '+refs/heads/release/v*:refs/remotes/origin/release/*'
    
    # Get all release branches
    git branch -r | awk '/origin\/release\/v[0-9]+\.[0-9]+\.[0-9]+/ {print $1}' | sort -V
}

# Function to get the latest release from GitHub API
# Returns the latest release tag name
get_latest_kairos_release() {
    local api_url="https://api.github.com/repos/kairos-io/kairos/releases/latest"
    local response
    
    if ! response=$(_curl_github "$api_url"); then
        echo "Error: Failed to fetch latest release from GitHub API" >&2
        return 1
    fi
    
    local tag_name=$(echo "$response" | jq -r '.tag_name // empty')
    
    if [ -z "$tag_name" ] || [ "$tag_name" = "null" ]; then
        echo "Error: No tag name found in API response" >&2
        return 1
    fi
    
    echo "$tag_name"
}

# Function to check if a release branch already exists
# Arguments:
#   $1: version tag (e.g., v3.5.3)
# Returns: 0 if exists, 1 if not
release_branch_exists() {
    local version="$1"
    local branch_name="release/$version"
    
    git show-ref --verify --quiet "refs/remotes/origin/$branch_name"
}

# Function to extract KAIROS_INIT version from Dockerfile
# Arguments:
#   $1: version tag (e.g., v3.5.3)
# Returns: KAIROS_INIT version or empty string on error
get_kairos_init_version() {
    local version="$1"

    # kairos-init is released with Kairos since it moved into the Kairos
    # repository, and the release images are built with that same tag. The
    # KAIROS_INIT default in images/Dockerfile is only a fallback for local
    # builds and stays behind.
    if release_ships_core_components "$version"; then
        echo "$version"
        return 0
    fi

    local dockerfile_url="https://raw.githubusercontent.com/kairos-io/kairos/refs/tags/$version/images/Dockerfile"
    local response
    
    if ! response=$(_curl_raw "$dockerfile_url"); then
        echo "Error: Failed to fetch Dockerfile for version $version" >&2
        return 1
    fi
    
    local kairos_init_version=$(echo "$response" | grep -E '^ARG KAIROS_INIT=' | sed 's/ARG KAIROS_INIT=//' | tr -d '\r\n')
    
    if [ -z "$kairos_init_version" ]; then
        echo "Error: KAIROS_INIT version not found in Dockerfile" >&2
        return 1
    fi
    
    echo "$kairos_init_version"
}

# Function to extract K3s version from GitHub release artifacts
# Arguments:
#   $1: kairos_version (e.g., v3.5.3)
# Returns: K3s version (e.g., v1.33.4) or empty string on error
get_k3s_version_from_release() {
    local kairos_version="$1"
    local api_url="https://api.github.com/repos/kairos-io/kairos/releases/tags/$kairos_version"
    local response
    
    if ! response=$(_curl_github "$api_url"); then
        echo "Error: Failed to fetch release data for version $kairos_version" >&2
        return 1
    fi
    
    # Extract artifact names that contain "+k3s"
    local k3s_versions=$(echo "$response" | jq -r '.assets[] | select(.name | contains("+k3s")) | .name' 2>/dev/null)
    
    if [ -z "$k3s_versions" ]; then
        echo "Error: No K3s artifacts found in release $kairos_version" >&2
        return 1
    fi
    
    # Extract K3s versions from artifact names
    # Pattern: extract v1.31.12+k3s1 from "kairos-alpine-3.21-standard-amd64-generic-v3.5.3-k3sv1.31.12+k3s1.iso"
    local extracted_versions=$(echo "$k3s_versions" | grep -oE 'k3sv[0-9]+\.[0-9]+\.[0-9]+\+k3s[0-9]+' | sed 's/k3s//' | sort -u)
    
    if [ -z "$extracted_versions" ]; then
        echo "Error: Could not extract K3s versions from artifact names" >&2
        return 1
    fi
    
    # Get the highest semantic version
    local highest_version=$(echo "$extracted_versions" | sort -V | tail -n1)
    
    echo "$highest_version"
}

# Function to get the latest AuroraBoot release from GitHub API
# Returns: latest AuroraBoot version tag (e.g., v0.4.5)
get_latest_auroraboot_version() {
    local api_url="https://api.github.com/repos/kairos-io/AuroraBoot/releases/latest"
    local response
    
    if ! response=$(_curl_github "$api_url"); then
        echo "Error: Failed to fetch latest AuroraBoot release from GitHub API" >&2
        return 1
    fi
    
    local tag_name=$(echo "$response" | jq -r '.tag_name // empty')
    
    if [ -z "$tag_name" ] || [ "$tag_name" = "null" ]; then
        echo "Error: No tag name found in AuroraBoot API response" >&2
        return 1
    fi
    
    echo "$tag_name"
}

# Function to pick the AuroraBoot version a Kairos release is documented with
# AuroraBoot is released with Kairos under the same version, so a release that
# carries auroraboot_* archives uses its own version. A release cut before
# AuroraBoot moved into the Kairos repository has none and uses the last
# standalone AuroraBoot release.
# Arguments:
#   $1: kairos_version (e.g., v4.6.0)
# Returns: AuroraBoot version tag
get_auroraboot_version() {
    local kairos_version="${1:-}"
    if [ -z "$kairos_version" ]; then
        get_latest_auroraboot_version
        return
    fi

    local api_url="https://api.github.com/repos/kairos-io/kairos/releases/tags/$kairos_version"
    local response
    if ! response=$(_curl_github "$api_url"); then
        echo "Error: Failed to fetch release $kairos_version from GitHub API" >&2
        return 1
    fi

    if echo "$response" | jq -e '[.assets[]?.name | select(startswith("auroraboot_"))] | length > 0' >/dev/null; then
        echo "$kairos_version"
    else
        get_latest_auroraboot_version
    fi
}

# Function to extract Hadron version from GitHub release artifacts
# Arguments:
#   $1: kairos_version (e.g., v4.0.3)
# Returns: Hadron version (e.g., v0.0.4) or empty string on error
# Function to extract k0s version from GitHub release artifacts
# Arguments:
#   $1: kairos_version (e.g., v4.0.1)
# Returns: k0s version (e.g., v1.34.4+k0s.0) or empty string if not found
get_k0s_version_from_release() {
    local kairos_version="$1"
    local api_url="https://api.github.com/repos/kairos-io/kairos/releases/tags/$kairos_version"
    local response
    
    if ! response=$(_curl_github "$api_url"); then
        echo "Error: Failed to fetch release data for version $kairos_version" >&2
        return 1
    fi
    
    # Extract artifact names that contain "+k0s"
    local k0s_versions=$(echo "$response" | jq -r '.assets[] | select(.name | contains("+k0s")) | .name' 2>/dev/null)
    
    if [ -z "$k0s_versions" ]; then
        # k0s artifacts not found in this release - return empty (not an error)
        echo ""
        return 0
    fi
    
    # Extract k0s versions from artifact names
    # Pattern: extract v1.34.4+k0s.0 from "kairos-hadron-v0.0.4-standard-amd64-generic-v4.0.1-k0sv1.34.4+k0s.0.iso"
    local extracted_versions=$(echo "$k0s_versions" | grep -oE 'k0sv[0-9]+\.[0-9]+\.[0-9]+\+k0s\.[0-9]+' | sed 's/k0s//' | sort -u)
    
    if [ -z "$extracted_versions" ]; then
        echo ""
        return 0
    fi
    
    # Get the highest semantic version
    local highest_version=$(echo "$extracted_versions" | sort -V | tail -n1)
    
    echo "$highest_version"
}

get_hadron_version_from_release() {
    local kairos_version="$1"
    local api_url="https://api.github.com/repos/kairos-io/kairos/releases/tags/$kairos_version"
    local response
    
    if ! response=$(_curl_github "$api_url"); then
        echo "Error: Failed to fetch release data for version $kairos_version" >&2
        return 1
    fi
    
    # Extract artifact names that contain "hadron"
    local hadron_artifacts=$(echo "$response" | jq -r '.assets[] | select(.name | contains("hadron")) | .name' 2>/dev/null)
    
    if [ -z "$hadron_artifacts" ]; then
        echo "Error: No Hadron artifacts found in release $kairos_version" >&2
        return 1
    fi
    
    # Extract Hadron version from artifact names
    # Pattern: extract v0.0.4 from "kairos-hadron-v0.0.4-core-amd64-generic-v4.0.3.iso"
    local extracted_version=$(echo "$hadron_artifacts" | grep -oE 'hadron-v[0-9]+\.[0-9]+\.[0-9]+' | sed 's/hadron-//' | sort -Vu | tail -n1)
    
    if [ -z "$extracted_version" ]; then
        echo "Error: Could not extract Hadron version from artifact names" >&2
        return 1
    fi
    
    echo "$extracted_version"
}

# Function to tell whether a Kairos release ships the agent, immucore and the
# Kairos provider itself. Since they moved into the Kairos repository they are
# released under the Kairos version and the release carries a provider-kairos
# archive. An earlier release pins them in the kairos-init Makefile instead.
# Arguments:
#   $1: kairos_version (e.g., v4.6.0)
# Returns: 0 if the release ships them, 1 if not or if the release is unknown
release_ships_core_components() {
    local kairos_version="${1:-}"
    [ -n "$kairos_version" ] || return 1

    local response
    response=$(_curl_github "https://api.github.com/repos/kairos-io/kairos/releases/tags/$kairos_version") || return 1
    echo "$response" | jq -e '[.assets[]?.name | select(startswith("provider-kairos-"))] | length > 0' >/dev/null
}

# Function to fetch subcomponent versions from kairos-init Makefile and kairos release
# Arguments:
#   $1: kairos_init_version (e.g., v0.5.20)
#   $2: kairos_version (e.g., v3.5.3)
# Returns: JSON object with component versions
get_component_versions() {
    local kairos_init_version="$1"
    local kairos_version="${2:-}"
    local agent_version immucore_version provider_version

    if release_ships_core_components "$kairos_version"; then
        agent_version="$kairos_version"
        immucore_version="$kairos_version"
        provider_version="$kairos_version"
    else
        local makefile_url="https://raw.githubusercontent.com/kairos-io/kairos-init/refs/tags/$kairos_init_version/Makefile"
        local response
        if ! response=$(_curl_raw "$makefile_url"); then
            echo "Error: Failed to fetch Makefile for kairos-init version $kairos_init_version" >&2
            return 1
        fi

        # Extract version variables from Makefile
        agent_version=$(echo "$response" | grep -E '^AGENT_VERSION\s*:?=' | sed 's/.*:=\s*//' | tr -d '\r\n')
        immucore_version=$(echo "$response" | grep -E '^IMMUCORE_VERSION\s*:?=' | sed 's/.*:=\s*//' | tr -d '\r\n')
        provider_version=$(echo "$response" | grep -E '^PROVIDER_KAIROS_VERSION\s*:?=' | sed 's/.*:=\s*//' | tr -d '\r\n')
    fi

    # AuroraBoot is released with Kairos
    local auroraboot_version
    auroraboot_version=$(get_auroraboot_version "$kairos_version")
    if [ $? -ne 0 ]; then
        echo "Error: Failed to get AuroraBoot version" >&2
        return 1
    fi
    
    # Get K3s, k0s, and Hadron versions from GitHub release artifacts (kairos_version is required)
    local k3s_version=""
    local k0s_version=""
    local hadron_version=""
    if [ -n "$kairos_version" ]; then
        k3s_version=$(get_k3s_version_from_release "$kairos_version")
        if [ $? -ne 0 ]; then
            echo "Error: Failed to get K3s version from release for version $kairos_version" >&2
            return 1
        fi
        
        k0s_version=$(get_k0s_version_from_release "$kairos_version")
        if [ $? -ne 0 ]; then
            echo "Error: Failed to get k0s version from release for version $kairos_version" >&2
            return 1
        fi
        
        hadron_version=$(get_hadron_version_from_release "$kairos_version")
        if [ $? -ne 0 ]; then
            echo "Error: Failed to get Hadron version from release for version $kairos_version" >&2
            return 1
        fi
    else
        echo "Error: kairos_version is required to extract K3s, k0s, and Hadron versions from release" >&2
        return 1
    fi
    
    # Create JSON object
    cat << EOF
{
  "agent_version": "$agent_version",
  "immucore_version": "$immucore_version",
  "provider_version": "$provider_version",
  "auroraboot_version": "$auroraboot_version",
  "hadron_version": "$hadron_version",
  "k3s_version": "$k3s_version",
  "k0s_version": "$k0s_version"
}
EOF
}

# Function to validate semantic version
# Arguments:
#   $1: version string
# Returns: 0 if valid, 1 if invalid
validate_semantic_version() {
    local version="$1"
    
    if [[ "$version" =~ ^v[0-9]+\.[0-9]+\.[0-9]+(-[a-zA-Z0-9.-]+)?(\+[a-zA-Z0-9.-]+)?$ ]]; then
        return 0
    else
        return 1
    fi
}

# Function to fetch and process release branches
# Returns a list of the latest patch version for each minor version
fetch_latest_releases() {
    # Get all releases and process them to keep only latest patch per minor version
    # Filter out versions with build numbers (e.g., v2.3.4-rc2)
    fetch_all_releases | \
    awk -F'/' '{
        version=$3
        # Skip versions that contain a hyphen (build numbers like -rc2, -alpha1, etc.)
        if (version ~ /-/) {
            next
        }
        split(version, parts, ".")
        minor_ver = parts[1]"."parts[2]
        if (!latest[minor_ver] || parts[3] > latest_patch[minor_ver]) {
            latest_patch[minor_ver] = parts[3]
            latest[minor_ver] = $0
        }
    } END {
        for (v in latest) print latest[v]
    }' | sort -V
}

# Function to bump version according to semver rules
# Arguments:
#   $1: current version (without 'v' prefix)
#   $2: bump type (major|minor|patch)
# Returns: new version number
bump_version() {
    local version=$1
    local bump_type=$2
    
    # Split version into components
    IFS='.' read -r major minor patch <<< "$version"
    
    case "$bump_type" in
        "major")
            echo "$((major + 1)).0.0"
            ;;
        "minor")
            echo "$major.$((minor + 1)).0"
            ;;
        "patch")
            echo "$major.$minor.$((patch + 1))"
            ;;
        *)
            echo "Invalid bump type: $bump_type" >&2
            return 1
            ;;
    esac
}